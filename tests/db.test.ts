import { describe, expect, it } from "vitest";
import { mapRow } from "../src/db/chats";
import { normalizeTopic } from "../src/types";

describe("normalizeTopic", () => {
  it("keeps known topics", () => {
    expect(normalizeTopic("ai")).toBe("ai");
    expect(normalizeTopic("all")).toBe("all");
    expect(normalizeTopic("society")).toBe("society");
  });

  it("defaults missing/unknown topics to all", () => {
    expect(normalizeTopic(undefined)).toBe("all");
    expect(normalizeTopic(null)).toBe("all");
    expect(normalizeTopic("")).toBe("all");
    expect(normalizeTopic("unknown")).toBe("all");
  });
});

describe("mapRow topic backwards compatibility", () => {
  const base = {
    chat_id: 42,
    city_name: "Minsk",
    country: "Belarus",
    latitude: 53.9,
    longitude: 27.5667,
    timezone: "Europe/Minsk",
    level: "B2",
    send_time: "08:00",
    paused: 0,
    last_sent_date: null,
    awaiting: null,
    created_at: "2026-01-01",
    updated_at: "2026-01-01",
  };

  it("defaults missing topic column to all", () => {
    const chat = mapRow({ ...base });
    expect(chat.topic).toBe("all");
  });

  it("defaults null/unknown topic values to all", () => {
    expect(mapRow({ ...base, topic: null }).topic).toBe("all");
    expect(mapRow({ ...base, topic: "nope" }).topic).toBe("all");
  });

  it("preserves a valid topic", () => {
    expect(mapRow({ ...base, topic: "nature" }).topic).toBe("nature");
  });
});

describe("updateChat topic persistence (mock D1)", () => {
  it("writes topic in UPDATE and INSERT defaults", async () => {
    const runs: Array<{ sql: string; binds: unknown[] }> = [];
    let storedTopic: string | undefined;

    const db = {
      prepare(sql: string) {
        return {
          bind(...binds: unknown[]) {
            return {
              async first() {
                if (sql.includes("SELECT * FROM chats")) {
                  if (storedTopic === undefined && !sql.includes("WHERE")) {
                    return null;
                  }
                  if (storedTopic === undefined) return null;
                  return {
                    chat_id: 7,
                    city_name: "Minsk",
                    country: "Belarus",
                    latitude: 53.9,
                    longitude: 27.5667,
                    timezone: "Europe/Minsk",
                    level: "B2",
                    topic: storedTopic,
                    send_time: "08:00",
                    paused: 0,
                    last_sent_date: null,
                    awaiting: null,
                    created_at: "2026-01-01",
                    updated_at: "2026-01-01",
                  };
                }
                return null;
              },
              async run() {
                runs.push({ sql, binds });
                if (sql.includes("INSERT INTO chats")) {
                  storedTopic = String(binds[7] ?? "all");
                }
                if (sql.includes("UPDATE chats SET") && sql.includes("topic = ?")) {
                  storedTopic = String(binds[0]);
                }
                return { success: true };
              },
              async all() {
                return { results: [] };
              },
            };
          },
        };
      },
      async batch() {
        return [];
      },
    } as unknown as D1Database;

    const { ensureChat, updateChat } = await import("../src/db/chats");

    // First ensure creates with default topic
    const created = await ensureChat(db, 7);
    expect(created.topic).toBe("all");
    expect(runs.some((r) => r.sql.includes("INSERT INTO chats"))).toBe(true);
    expect(runs.find((r) => r.sql.includes("INSERT"))!.binds).toContain("all");

    const updated = await updateChat(db, 7, { topic: "ai" });
    expect(updated.topic).toBe("ai");
    expect(
      runs.some(
        (r) => r.sql.includes("topic = ?") && r.binds.includes("ai"),
      ),
    ).toBe(true);
  });
});

describe("clearSentWords pool-scoped reset", () => {
  it("deletes only provided word ids", async () => {
    const deleted: unknown[][] = [];
    const db = {
      prepare(sql: string) {
        return {
          bind(...binds: unknown[]) {
            return {
              async run() {
                if (sql.includes("DELETE FROM sent_words")) {
                  deleted.push(binds);
                }
                return { success: true };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const { clearSentWords } = await import("../src/db/chats");
    await clearSentWords(db, 1, "B2", ["b2-ai-01", "b2-ai-02"]);
    expect(deleted).toHaveLength(1);
    expect(deleted[0]).toEqual([1, "b2-ai-01", "b2-ai-02"]);
  });
});
