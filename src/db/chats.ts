import type {
  AwaitingInput,
  ChatSettings,
  EnglishLevel,
  GeoCity,
  TopicSelection,
} from "../types";
import {
  DEFAULT_CITY,
  DEFAULT_LEVEL,
  DEFAULT_REFRESH_WORDS_EVERY_TIME,
  DEFAULT_SEND_TIME,
  DEFAULT_SHOW_EXAMPLES,
  DEFAULT_TOPICS_KEY,
  normalizeRefreshWordsEveryTime,
  normalizeShowExamples,
  normalizeTopics,
  serializeTopics,
} from "../types";

interface ChatRow {
  chat_id: number;
  city_name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  level: string;
  topic?: string | null;
  topics?: string | null;
  show_examples?: number | null;
  refresh_words_every_time?: number | null;
  send_time: string;
  paused: number;
  last_sent_date: string | null;
  awaiting: string | null;
  created_at: string;
  updated_at: string;
}

export function mapRow(row: ChatRow): ChatSettings {
  return {
    chat_id: row.chat_id,
    city_name: row.city_name,
    country: row.country,
    latitude: row.latitude,
    longitude: row.longitude,
    timezone: row.timezone,
    level: row.level as EnglishLevel,
    topics: normalizeTopics(row.topics, row.topic),
    show_examples: normalizeShowExamples(row.show_examples),
    refresh_words_every_time: normalizeRefreshWordsEveryTime(
      row.refresh_words_every_time,
    ),
    send_time: row.send_time,
    paused: row.paused === 1,
    last_sent_date: row.last_sent_date,
    awaiting: (row.awaiting as AwaitingInput) ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getChat(
  db: D1Database,
  chatId: number,
): Promise<ChatSettings | null> {
  const row = await db
    .prepare("SELECT * FROM chats WHERE chat_id = ?")
    .bind(chatId)
    .first<ChatRow>();
  return row ? mapRow(row) : null;
}

export async function ensureChat(
  db: D1Database,
  chatId: number,
): Promise<ChatSettings> {
  const existing = await getChat(db, chatId);
  if (existing) return existing;

  await db
    .prepare(
      `INSERT INTO chats (
        chat_id, city_name, country, latitude, longitude, timezone,
        level, topic, topics, show_examples, refresh_words_every_time, send_time, paused
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    )
    .bind(
      chatId,
      DEFAULT_CITY.name,
      DEFAULT_CITY.country,
      DEFAULT_CITY.latitude,
      DEFAULT_CITY.longitude,
      DEFAULT_CITY.timezone,
      DEFAULT_LEVEL,
      DEFAULT_TOPICS_KEY,
      DEFAULT_TOPICS_KEY,
      DEFAULT_SHOW_EXAMPLES ? 1 : 0,
      DEFAULT_REFRESH_WORDS_EVERY_TIME ? 1 : 0,
      DEFAULT_SEND_TIME,
    )
    .run();

  const created = await getChat(db, chatId);
  if (!created) throw new Error("Failed to create chat");
  return created;
}

export async function updateChat(
  db: D1Database,
  chatId: number,
  patch: Partial<{
    city: GeoCity;
    level: EnglishLevel;
    topics: TopicSelection;
    show_examples: boolean;
    refresh_words_every_time: boolean;
    send_time: string;
    paused: boolean;
    last_sent_date: string | null;
    awaiting: AwaitingInput;
  }>,
): Promise<ChatSettings> {
  await ensureChat(db, chatId);
  const sets: string[] = ["updated_at = datetime('now')"];
  const values: unknown[] = [];

  if (patch.city) {
    sets.push(
      "city_name = ?",
      "country = ?",
      "latitude = ?",
      "longitude = ?",
      "timezone = ?",
    );
    values.push(
      patch.city.name,
      patch.city.country,
      patch.city.latitude,
      patch.city.longitude,
      patch.city.timezone,
    );
  }
  if (patch.level !== undefined) {
    sets.push("level = ?");
    values.push(patch.level);
  }
  if (patch.topics !== undefined) {
    const key = serializeTopics(patch.topics);
    // Keep legacy `topic` in sync for any pre-deploy readers / tooling.
    sets.push("topics = ?", "topic = ?");
    values.push(key, key.includes(",") ? DEFAULT_TOPICS_KEY : key);
  }
  if (patch.show_examples !== undefined) {
    sets.push("show_examples = ?");
    values.push(patch.show_examples ? 1 : 0);
  }
  if (patch.refresh_words_every_time !== undefined) {
    sets.push("refresh_words_every_time = ?");
    values.push(patch.refresh_words_every_time ? 1 : 0);
  }
  if (patch.send_time !== undefined) {
    sets.push("send_time = ?");
    values.push(patch.send_time);
  }
  if (patch.paused !== undefined) {
    sets.push("paused = ?");
    values.push(patch.paused ? 1 : 0);
  }
  if (patch.last_sent_date !== undefined) {
    sets.push("last_sent_date = ?");
    values.push(patch.last_sent_date);
  }
  if (patch.awaiting !== undefined) {
    sets.push("awaiting = ?");
    values.push(patch.awaiting);
  }

  values.push(chatId);
  await db
    .prepare(`UPDATE chats SET ${sets.join(", ")} WHERE chat_id = ?`)
    .bind(...values)
    .run();

  const updated = await getChat(db, chatId);
  if (!updated) throw new Error("Chat missing after update");
  return updated;
}

export async function listActiveChats(db: D1Database): Promise<ChatSettings[]> {
  const { results } = await db
    .prepare("SELECT * FROM chats WHERE paused = 0")
    .all<ChatRow>();
  return (results ?? []).map(mapRow);
}

export async function getSentWordIds(
  db: D1Database,
  chatId: number,
  level: EnglishLevel,
): Promise<Set<string>> {
  const { results } = await db
    .prepare(
      level === "Mix"
        ? "SELECT word_id FROM sent_words WHERE chat_id = ?"
        : "SELECT word_id FROM sent_words WHERE chat_id = ? AND level = ?",
    )
    .bind(...(level === "Mix" ? [chatId] : [chatId, level]))
    .all<{ word_id: string }>();

  return new Set((results ?? []).map((r) => r.word_id));
}

export async function markWordsSent(
  db: D1Database,
  chatId: number,
  words: Array<{ id: string; level: string }>,
): Promise<void> {
  if (words.length === 0) return;
  const stmts = words.map((w) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO sent_words (chat_id, word_id, level) VALUES (?, ?, ?)`,
      )
      .bind(chatId, w.id, w.level),
  );
  await db.batch(stmts);
}

/** Cached word IDs for a (chat, local_date, level, topicsKey) digest slot. */
export async function getDailyWords(
  db: D1Database,
  chatId: number,
  localDate: string,
  level: EnglishLevel,
  topicsKey: string,
): Promise<string[] | null> {
  const row = await db
    .prepare(
      `SELECT words_json FROM daily_words
       WHERE chat_id = ? AND local_date = ? AND level = ? AND topic = ?`,
    )
    .bind(chatId, localDate, level, topicsKey)
    .first<{ words_json: string }>();

  if (!row?.words_json) return null;
  try {
    const parsed = JSON.parse(row.words_json) as unknown;
    if (
      !Array.isArray(parsed) ||
      parsed.length === 0 ||
      !parsed.every((id) => typeof id === "string" && id.length > 0)
    ) {
      return null;
    }
    return parsed as string[];
  } catch {
    return null;
  }
}

/** Upsert today's word IDs for (chat, local_date, level, topicsKey). */
export async function upsertDailyWords(
  db: D1Database,
  chatId: number,
  localDate: string,
  level: EnglishLevel,
  topicsKey: string,
  wordIds: readonly string[],
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO daily_words (chat_id, local_date, level, topic, words_json)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(chat_id, local_date, level, topic)
       DO UPDATE SET words_json = excluded.words_json`,
    )
    .bind(chatId, localDate, level, topicsKey, JSON.stringify([...wordIds]))
    .run();
}

/**
 * Clear seen-word history for a selection pool.
 * When `wordIds` is provided, only those IDs are cleared (topic-scoped reset).
 * Otherwise falls back to level-wide clear (Mix → all for chat).
 */
export async function clearSentWords(
  db: D1Database,
  chatId: number,
  level: EnglishLevel,
  wordIds?: ReadonlySet<string> | readonly string[],
): Promise<void> {
  const ids = wordIds
    ? Array.isArray(wordIds)
      ? wordIds
      : [...wordIds]
    : null;

  if (ids && ids.length > 0) {
    // D1 has a bind limit; chunk deletes.
    const chunkSize = 40;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const placeholders = chunk.map(() => "?").join(", ");
      await db
        .prepare(
          `DELETE FROM sent_words WHERE chat_id = ? AND word_id IN (${placeholders})`,
        )
        .bind(chatId, ...chunk)
        .run();
    }
    return;
  }

  if (level === "Mix") {
    await db
      .prepare("DELETE FROM sent_words WHERE chat_id = ?")
      .bind(chatId)
      .run();
  } else {
    await db
      .prepare("DELETE FROM sent_words WHERE chat_id = ? AND level = ?")
      .bind(chatId, level)
      .run();
  }
}
