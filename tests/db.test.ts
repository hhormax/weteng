import { describe, expect, it } from "vitest";
import { mapRow } from "../src/db/chats";
import {
  allTopicsSelected,
  normalizeRefreshWordsEveryTime,
  normalizeShowExamples,
  normalizeTopic,
  normalizeTopics,
  parseTopics,
  serializeTopics,
  toggleTopicSelection,
} from "../src/types";

describe("normalizeTopic (legacy)", () => {
  it("keeps known single topics", () => {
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
    expect(normalizeTopic("ai,tech")).toBe("all");
  });
});

describe("parseTopics / serializeTopics / toggle", () => {
  it("parses all / empty / unknown as all topics", () => {
    expect(parseTopics("all")).toEqual(allTopicsSelected());
    expect(parseTopics(null)).toEqual(allTopicsSelected());
    expect(parseTopics(undefined)).toEqual(allTopicsSelected());
    expect(parseTopics("")).toEqual(allTopicsSelected());
    expect(parseTopics("nope")).toEqual(allTopicsSelected());
  });

  it("migrates legacy single topic values", () => {
    expect(parseTopics("ai")).toEqual(["ai"]);
    expect(parseTopics("nature")).toEqual(["nature"]);
    expect(normalizeTopics(null, "tech")).toEqual(["tech"]);
    expect(normalizeTopics(undefined, "all")).toEqual(allTopicsSelected());
    expect(normalizeTopics(undefined, null)).toEqual(allTopicsSelected());
  });

  it("parses multi-select and canonicalizes sort order", () => {
    expect(parseTopics("tech,ai")).toEqual(["ai", "tech"]);
    expect(parseTopics("society,ai,nature")).toEqual([
      "ai",
      "nature",
      "society",
    ]);
  });

  it("serializes all → all, one → tag, many → sorted csv", () => {
    expect(serializeTopics(allTopicsSelected())).toBe("all");
    expect(serializeTopics(["ai"])).toBe("ai");
    expect(serializeTopics(["tech", "ai"])).toBe("ai,tech");
    expect(serializeTopics(parseTopics("ai,tech"))).toBe("ai,tech");
  });

  it("toggle adds/removes and blocks unchecking the last topic", () => {
    const added = toggleTopicSelection(["ai"], "tech");
    expect(added).toEqual({ ok: true, topics: ["ai", "tech"] });

    const removed = toggleTopicSelection(["ai", "tech"], "ai");
    expect(removed).toEqual({ ok: true, topics: ["tech"] });

    const blocked = toggleTopicSelection(["tech"], "tech");
    expect(blocked).toEqual({ ok: false, topics: ["tech"] });
  });

  it("prefers topics column over legacy topic", () => {
    expect(normalizeTopics("ai,nature", "tech")).toEqual(["ai", "nature"]);
    expect(normalizeTopics("all", "ai")).toEqual(allTopicsSelected());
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

describe("normalizeRefreshWordsEveryTime", () => {
  it("defaults missing/null to false (once per day)", () => {
    expect(normalizeRefreshWordsEveryTime(undefined)).toBe(false);
    expect(normalizeRefreshWordsEveryTime(null)).toBe(false);
  });

  it("treats 0 as false and non-zero as true", () => {
    expect(normalizeRefreshWordsEveryTime(0)).toBe(false);
    expect(normalizeRefreshWordsEveryTime(1)).toBe(true);
    expect(normalizeRefreshWordsEveryTime(false)).toBe(false);
    expect(normalizeRefreshWordsEveryTime(true)).toBe(true);
  });
});

describe("mapRow topics / show_examples / refresh_words backwards compatibility", () => {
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

  it("defaults missing topics+topic columns to all topics", () => {
    const chat = mapRow({ ...base });
    expect(chat.topics).toEqual(allTopicsSelected());
  });

  it("migrates legacy topic column when topics is missing", () => {
    expect(mapRow({ ...base, topic: "nature" }).topics).toEqual(["nature"]);
    expect(mapRow({ ...base, topic: "all" }).topics).toEqual(
      allTopicsSelected(),
    );
    expect(mapRow({ ...base, topic: null }).topics).toEqual(
      allTopicsSelected(),
    );
    expect(mapRow({ ...base, topic: "nope" }).topics).toEqual(
      allTopicsSelected(),
    );
  });

  it("reads multi-select topics column", () => {
    expect(mapRow({ ...base, topics: "ai,tech" }).topics).toEqual([
      "ai",
      "tech",
    ]);
    expect(mapRow({ ...base, topics: "all" }).topics).toEqual(
      allTopicsSelected(),
    );
  });

  it("defaults missing/null show_examples to false", () => {
    expect(mapRow({ ...base }).show_examples).toBe(false);
    expect(mapRow({ ...base, show_examples: null }).show_examples).toBe(false);
  });

  it("maps show_examples 0/1", () => {
    expect(mapRow({ ...base, show_examples: 0 }).show_examples).toBe(false);
    expect(mapRow({ ...base, show_examples: 1 }).show_examples).toBe(true);
  });

  it("defaults missing/null refresh_words_every_time to false", () => {
    expect(mapRow({ ...base }).refresh_words_every_time).toBe(false);
    expect(
      mapRow({ ...base, refresh_words_every_time: null }).refresh_words_every_time,
    ).toBe(false);
  });

  it("maps refresh_words_every_time 0/1", () => {
    expect(
      mapRow({ ...base, refresh_words_every_time: 0 }).refresh_words_every_time,
    ).toBe(false);
    expect(
      mapRow({ ...base, refresh_words_every_time: 1 }).refresh_words_every_time,
    ).toBe(true);
  });
});

describe("updateChat topics / show_examples / refresh persistence (mock D1)", () => {
  it("writes topics, show_examples, refresh_words in UPDATE and INSERT defaults", async () => {
    const runs: Array<{ sql: string; binds: unknown[] }> = [];
    let storedTopic: string | undefined;
    let storedTopics: string | undefined;
    let storedShowExamples: number | undefined;
    let storedRefresh: number | undefined;

    const db = {
      prepare(sql: string) {
        return {
          bind(...binds: unknown[]) {
            return {
              async first() {
                if (sql.includes("SELECT * FROM chats")) {
                  if (storedTopics === undefined && storedTopic === undefined) {
                    return null;
                  }
                  return {
                    chat_id: 7,
                    city_name: "Minsk",
                    country: "Belarus",
                    latitude: 53.9,
                    longitude: 27.5667,
                    timezone: "Europe/Minsk",
                    level: "B2",
                    topic: storedTopic ?? "all",
                    topics: storedTopics ?? "all",
                    show_examples: storedShowExamples ?? 0,
                    refresh_words_every_time: storedRefresh ?? 0,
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
                  // chatId, city…timezone, level, topic, topics, show_examples, refresh, send_time
                  storedTopic = String(binds[7] ?? "all");
                  storedTopics = String(binds[8] ?? "all");
                  storedShowExamples = Number(binds[9] ?? 0);
                  storedRefresh = Number(binds[10] ?? 0);
                }
                if (sql.includes("UPDATE chats SET") && sql.includes("topics = ?")) {
                  storedTopics = String(binds[0]);
                  if (sql.includes("topic = ?")) {
                    storedTopic = String(binds[1]);
                  }
                }
                if (
                  sql.includes("UPDATE chats SET") &&
                  sql.includes("show_examples = ?")
                ) {
                  storedShowExamples = Number(binds[0]);
                }
                if (
                  sql.includes("UPDATE chats SET") &&
                  sql.includes("refresh_words_every_time = ?")
                ) {
                  storedRefresh = Number(binds[0]);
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

    const created = await ensureChat(db, 7);
    expect(created.topics).toEqual(allTopicsSelected());
    expect(created.show_examples).toBe(false);
    expect(created.refresh_words_every_time).toBe(false);
    expect(runs.some((r) => r.sql.includes("INSERT INTO chats"))).toBe(true);
    const insert = runs.find((r) => r.sql.includes("INSERT"))!;
    expect(insert.binds).toContain("all");
    expect(insert.binds).toContain(0);
    expect(insert.sql).toContain("topics");
    expect(insert.sql).toContain("show_examples");
    expect(insert.sql).toContain("refresh_words_every_time");

    const updated = await updateChat(db, 7, { topics: ["ai"] });
    expect(updated.topics).toEqual(["ai"]);
    expect(
      runs.some(
        (r) => r.sql.includes("topics = ?") && r.binds.includes("ai"),
      ),
    ).toBe(true);

    const multi = await updateChat(db, 7, { topics: ["tech", "ai"] });
    expect(multi.topics).toEqual(["ai", "tech"]);
    expect(storedTopics).toBe("ai,tech");

    const toggled = await updateChat(db, 7, { show_examples: true });
    expect(toggled.show_examples).toBe(true);
    expect(
      runs.some(
        (r) =>
          r.sql.includes("show_examples = ?") && r.binds.includes(1),
      ),
    ).toBe(true);

    const refreshOn = await updateChat(db, 7, {
      refresh_words_every_time: true,
    });
    expect(refreshOn.refresh_words_every_time).toBe(true);
    expect(
      runs.some(
        (r) =>
          r.sql.includes("refresh_words_every_time = ?") &&
          r.binds.includes(1),
      ),
    ).toBe(true);
  });
});

describe("daily_words get/upsert (mock D1)", () => {
  it("round-trips word ids for (chat, date, level, topicsKey)", async () => {
    const store = new Map<string, string>();

    const db = {
      prepare(sql: string) {
        return {
          bind(...binds: unknown[]) {
            return {
              async first() {
                if (sql.includes("SELECT words_json FROM daily_words")) {
                  const key = `${binds[0]}|${binds[1]}|${binds[2]}|${binds[3]}`;
                  const words_json = store.get(key);
                  return words_json ? { words_json } : null;
                }
                return null;
              },
              async run() {
                if (sql.includes("INSERT INTO daily_words")) {
                  const key = `${binds[0]}|${binds[1]}|${binds[2]}|${binds[3]}`;
                  store.set(key, String(binds[4]));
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

    const { getDailyWords, upsertDailyWords } = await import("../src/db/chats");

    expect(await getDailyWords(db, 1, "2026-12-26", "B2", "ai")).toBeNull();

    await upsertDailyWords(db, 1, "2026-12-26", "B2", "ai", [
      "a",
      "b",
      "c",
    ]);
    expect(await getDailyWords(db, 1, "2026-12-26", "B2", "ai")).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(await getDailyWords(db, 1, "2026-12-26", "B2", "nature")).toBeNull();

    await upsertDailyWords(db, 1, "2026-12-26", "B2", "ai,nature", [
      "x",
      "y",
      "z",
    ]);
    expect(await getDailyWords(db, 1, "2026-12-26", "B2", "ai,nature")).toEqual([
      "x",
      "y",
      "z",
    ]);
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
