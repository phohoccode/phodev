-- Expand status first so existing ACTIVE rows can be migrated safely.
ALTER TABLE `messenger_conversations`
  MODIFY `status` ENUM('ACTIVE', 'AI_ACTIVE', 'HUMAN_REQUIRED', 'HUMAN_ACTIVE', 'PAUSED', 'CLOSED') NOT NULL DEFAULT 'ACTIVE';

UPDATE `messenger_conversations` SET `status` = 'AI_ACTIVE' WHERE `status` = 'ACTIVE';

ALTER TABLE `messenger_conversations`
  MODIFY `status` ENUM('AI_ACTIVE', 'HUMAN_REQUIRED', 'HUMAN_ACTIVE', 'PAUSED', 'CLOSED') NOT NULL DEFAULT 'AI_ACTIVE',
  ADD COLUMN `assigned_admin_id` VARCHAR(191) NULL,
  ADD COLUMN `handoff_reason` ENUM('CUSTOMER_REQUEST', 'PAYMENT_ISSUE', 'REFUND_ISSUE', 'DISPUTE', 'ACCOUNT_ISSUE', 'PRODUCT_ISSUE', 'AI_UNCERTAIN', 'ABUSE_OR_ESCALATION', 'OTHER') NULL,
  ADD COLUMN `handoff_summary` TEXT NULL,
  ADD COLUMN `handoff_version` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `handoff_requested_at` DATETIME(3) NULL,
  ADD COLUMN `claimed_at` DATETIME(3) NULL,
  ADD COLUMN `first_human_response_at` DATETIME(3) NULL,
  ADD COLUMN `human_ended_at` DATETIME(3) NULL,
  ADD COLUMN `admin_last_read_at` DATETIME(3) NULL;

ALTER TABLE `messenger_messages`
  MODIFY `sender_type` ENUM('CUSTOMER', 'AI', 'ADMIN', 'SYSTEM') NOT NULL,
  ADD COLUMN `client_message_id` VARCHAR(64) NULL;

CREATE TABLE `messenger_page_settings` (
  `page_id` VARCHAR(191) NOT NULL,
  `ai_enabled` BOOLEAN NOT NULL DEFAULT true,
  `paused` BOOLEAN NOT NULL DEFAULT false,
  `pause_reason` VARCHAR(500) NULL,
  `updated_by_id` VARCHAR(191) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  INDEX `messenger_page_settings_paused_ai_enabled_idx`(`paused`, `ai_enabled`),
  PRIMARY KEY (`page_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `messenger_conversations_status_handoff_requested_at_idx` ON `messenger_conversations`(`status`, `handoff_requested_at`);
CREATE INDEX `messenger_conversations_assigned_admin_id_status_last_message_at_idx` ON `messenger_conversations`(`assigned_admin_id`, `status`, `last_message_at`);
CREATE INDEX `messenger_conversations_page_id_status_last_message_at_idx` ON `messenger_conversations`(`page_id`, `status`, `last_message_at`);
CREATE UNIQUE INDEX `messenger_messages_conversation_id_client_message_id_key` ON `messenger_messages`(`conversation_id`, `client_message_id`);

ALTER TABLE `messenger_conversations` ADD CONSTRAINT `messenger_conversations_assigned_admin_id_fkey` FOREIGN KEY (`assigned_admin_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `messenger_page_settings` ADD CONSTRAINT `messenger_page_settings_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
