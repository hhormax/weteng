-- Per-chat toggle: include example sentences under each vocab word in digests
ALTER TABLE chats ADD COLUMN show_examples INTEGER NOT NULL DEFAULT 1;
