-- Per-chat settings and delivery state
CREATE TABLE IF NOT EXISTS chats (
  chat_id INTEGER PRIMARY KEY NOT NULL,
  city_name TEXT NOT NULL DEFAULT 'Minsk',
  country TEXT NOT NULL DEFAULT 'Belarus',
  latitude REAL NOT NULL DEFAULT 53.9,
  longitude REAL NOT NULL DEFAULT 27.5667,
  timezone TEXT NOT NULL DEFAULT 'Europe/Minsk',
  level TEXT NOT NULL DEFAULT 'B2',
  send_time TEXT NOT NULL DEFAULT '08:00',
  paused INTEGER NOT NULL DEFAULT 0,
  last_sent_date TEXT,
  awaiting TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Words already sent to a chat (per level pool)
CREATE TABLE IF NOT EXISTS sent_words (
  chat_id INTEGER NOT NULL,
  word_id TEXT NOT NULL,
  level TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (chat_id, word_id),
  FOREIGN KEY (chat_id) REFERENCES chats(chat_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chats_active ON chats(paused, send_time);
CREATE INDEX IF NOT EXISTS idx_sent_words_chat_level ON sent_words(chat_id, level);
