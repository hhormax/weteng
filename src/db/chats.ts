import type {
  AwaitingInput,
  ChatSettings,
  EnglishLevel,
  GeoCity,
  VocabTopic,
} from "../types";
import {
  DEFAULT_CITY,
  DEFAULT_LEVEL,
  DEFAULT_SEND_TIME,
  DEFAULT_SHOW_EXAMPLES,
  DEFAULT_TOPIC,
  normalizeShowExamples,
  normalizeTopic,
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
  show_examples?: number | null;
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
    topic: normalizeTopic(row.topic),
    show_examples: normalizeShowExamples(row.show_examples),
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
        level, topic, show_examples, send_time, paused
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    )
    .bind(
      chatId,
      DEFAULT_CITY.name,
      DEFAULT_CITY.country,
      DEFAULT_CITY.latitude,
      DEFAULT_CITY.longitude,
      DEFAULT_CITY.timezone,
      DEFAULT_LEVEL,
      DEFAULT_TOPIC,
      DEFAULT_SHOW_EXAMPLES ? 1 : 0,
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
    topic: VocabTopic;
    show_examples: boolean;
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
  if (patch.topic !== undefined) {
    sets.push("topic = ?");
    values.push(normalizeTopic(patch.topic));
  }
  if (patch.show_examples !== undefined) {
    sets.push("show_examples = ?");
    values.push(patch.show_examples ? 1 : 0);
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
