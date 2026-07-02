ALTER TABLE `conversations`
  ADD COLUMN `is_locked` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `locked_at` DATETIME(3) NULL,
  ADD COLUMN `locked_by_admin_id` VARCHAR(191) NULL,
  ADD COLUMN `lock_reason` TEXT NULL;

CREATE INDEX `conversations_is_locked_idx` ON `conversations`(`is_locked`);
CREATE INDEX `conversations_locked_by_admin_id_idx` ON `conversations`(`locked_by_admin_id`);

ALTER TABLE `conversations`
  ADD CONSTRAINT `conversations_locked_by_admin_id_fkey`
  FOREIGN KEY (`locked_by_admin_id`) REFERENCES `users`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
