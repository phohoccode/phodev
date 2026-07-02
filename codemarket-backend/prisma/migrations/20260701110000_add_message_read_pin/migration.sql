ALTER TABLE `messages`
  ADD COLUMN `read_at` DATETIME(3) NULL,
  ADD COLUMN `is_pinned` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `pinned_at` DATETIME(3) NULL,
  ADD COLUMN `pinned_by` VARCHAR(191) NULL;

CREATE INDEX `messages_is_read_idx` ON `messages`(`is_read`);
CREATE INDEX `messages_is_pinned_idx` ON `messages`(`is_pinned`);
