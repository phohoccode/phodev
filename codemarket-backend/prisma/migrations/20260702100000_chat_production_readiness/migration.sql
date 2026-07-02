-- Add user last seen and optimize pinned message lookups.
ALTER TABLE `users` ADD COLUMN `last_seen_at` DATETIME(3) NULL;

CREATE INDEX `messages_conversation_id_is_pinned_pinned_at_idx` ON `messages`(`conversation_id`, `is_pinned`, `pinned_at`);
