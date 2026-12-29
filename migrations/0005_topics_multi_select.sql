-- Multi-select vocabulary topics per chat.
-- Additive + backward-safe: old code keeps reading/writing `topic`; new code prefers `topics`.
-- Canonical value: 'all' | single tag | comma-sorted tags (e.g. 'ai,nature,tech').
ALTER TABLE chats ADD COLUMN topics TEXT NOT NULL DEFAULT 'all';

-- Preserve single-topic preferences; leave 'all' (and unknown) as DEFAULT 'all'.
UPDATE chats
SET topics = topic
WHERE topic IN (
  'ai',
  'tech',
  'nature',
  'science',
  'business',
  'trading',
  'travel',
  'everyday',
  'society'
);
