-- Per-chat toggle: refresh vocab on every digest call vs once per local day
ALTER TABLE chats ADD COLUMN refresh_words_every_time INTEGER NOT NULL DEFAULT 0;

-- Cached word selection for (chat, local date, level, topic) — restores same words when
-- switching topics/levels back within the same day (when refresh_words_every_time = 0).
CREATE TABLE IF NOT EXISTS daily_words (
  chat_id INTEGER NOT NULL,
  local_date TEXT NOT NULL,
  level TEXT NOT NULL,
  topic TEXT NOT NULL,
  words_json TEXT NOT NULL,
  PRIMARY KEY (chat_id, local_date, level, topic)
);
