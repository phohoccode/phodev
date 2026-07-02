ALTER TABLE `messages`
  ADD COLUMN `is_revoked` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `revoked_at` DATETIME(3) NULL,
  ADD COLUMN `revoked_by` VARCHAR(191) NULL;

CREATE INDEX `messages_is_revoked_idx` ON `messages`(`is_revoked`);
