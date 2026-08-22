ALTER TABLE `admin_notification_deliveries`
  MODIFY `status` ENUM('PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
  ADD COLUMN `title` VARCHAR(255) NULL AFTER `subject`,
  ADD COLUMN `message` TEXT NULL AFTER `title`,
  ADD COLUMN `action_url` VARCHAR(500) NULL AFTER `message`,
  ADD COLUMN `action_label` VARCHAR(100) NULL AFTER `action_url`,
  ADD COLUMN `next_attempt_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `attempts`,
  ADD COLUMN `locked_at` DATETIME(3) NULL AFTER `next_attempt_at`,
  ADD COLUMN `locked_by` VARCHAR(191) NULL AFTER `locked_at`;

-- Historical PENDING rows predate the durable payload fields. Their SMTP
-- outcome is unknown, so do not auto-resend them after this worker is deployed.
UPDATE `admin_notification_deliveries`
SET
  `status` = 'SKIPPED',
  `last_error` = 'LEGACY_DELIVERY_HAS_NO_ASYNC_PAYLOAD'
WHERE `status` = 'PENDING' AND `title` IS NULL;

CREATE INDEX `admin_notif_status_next_created_idx`
  ON `admin_notification_deliveries`(`status`, `next_attempt_at`, `created_at`);
