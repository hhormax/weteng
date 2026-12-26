-- Vocabulary topic preference per chat (all | ai | tech | nature | science | business | travel | everyday | society)
ALTER TABLE chats ADD COLUMN topic TEXT NOT NULL DEFAULT 'all';
