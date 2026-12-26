import { describe, expect, it } from "vitest";
import { mapRow } from "../src/db/chats";
import { normalizeShowExamples, normalizeTopic } from "../src/types";

describe("normalizeTopic", () => {
  it("keeps known topics", () => {
    expect(normalizeTopic("ai")).toBe("ai");
    expect(normalizeTopic("all")).toBe("all");
    expect(normalizeTopic("trading")).toBe("trading");
    expect(normalizeTopic("society")).toBe("society");
  });

  it("defaults missing/unknown topics to all", () => {
    expect(normalizeTopic(undefined)).toBe("all");
    expect(normalizeTopic(null)).toBe("all");
    expect(normalizeTopic("")).toBe("all");
    expect(normalizeTopic("unknown")).toBe("all");
  });
});

describe("normalizeShowExamples", () => {
  it("defaults missing/null to false", () => {
    expect(normalizeShowExamples(undefined)).toBe(false);
    expect(normalizeShowExamples(null)).toBe(false);
  });

  it("treats 0 as false and non-zero as true", () => {
    expect(normalizeShowExamples(0)).toBe(false);
    expect(normalizeShowExamples(1)).toBe(true);
    expect(normalizeShowExamples(false)).toBe(false);
    expect(normalizeShowExamples(true)).toBe(true);
  });
});

describe("mapRow topic / show_examples backwards compatibility", () => {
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

  it("defaults missing/null show_examples to false", () => {
    expect(mapRow({ ...base }).show_examples).toBe(false);
    expect(mapRow({ ...base, show_examples: null }).show_examples).toBe(false);
  });

  it("maps show_examples 0/1", () => {
    expect(mapRow({ ...base, show_examples: 0 }).show_examples).toBe(false);
    expect(mapRow({ ...base, show_examples: 1 }).show_examples).toBe(true);
  });
});

describe("updateChat topic / show_examples persistence (mock D1)", () => {
  it("writes topic and show_examples in UPDATE and INSERT defaults", async () => {
    const runs: Array<{ sql: string; binds: unknown[] }> = [];
    let storedTopic: string | undefined;
    let storedShowExamples: number | undefined;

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
                    show_examples: storedShowExamples ?? 0,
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
                  // binds: chatId, city…timezone, level, topic, show_examples, send_time
                  storedTopic = String(binds[7] ?? "all");
                  storedShowExamples = Number(binds[8] ?? 0);
                }
                if (sql.includes("UPDATE chats SET") && sql.includes("topic = ?")) {
                  storedTopic = String(binds[0]);
                }
                if (
                  sql.includes("UPDATE chats SET") &&
                  sql.includes("show_examples = ?")
                ) {
                  storedShowExamples = Number(binds[0]);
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

    // First ensure creates with default topic + show_examples off
    const created = await ensureChat(db, 7);
    expect(created.topic).toBe("all");
    expect(created.show_examples).toBe(false);
    expect(runs.some((r) => r.sql.includes("INSERT INTO chats"))).toBe(true);
    const insert = runs.find((r) => r.sql.includes("INSERT"))!;
    expect(insert.binds).toContain("all");
    expect(insert.binds).toContain(0);
    expect(insert.sql).toContain("show_examples");

    const updated = await updateChat(db, 7, { topic: "ai" });
    expect(updated.topic).toBe("ai");
    expect(
      runs.some(
        (r) => r.sql.includes("topic = ?") && r.binds.includes("ai"),
      ),
    ).toBe(true);

    const toggled = await updateChat(db, 7, { show_examples: true });
    expect(toggled.show_examples).toBe(true);
    expect(
      runs.some(
        (r) =>
          r.sql.includes("show_examples = ?") && r.binds.includes(1),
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
