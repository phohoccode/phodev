-- Optimize chat pagination and enforce a single open report per conversation.
ALTER TABLE `conversation_reports` ADD COLUMN `open_key` VARCHAR(191) NULL;

UPDATE `conversation_reports` AS report
JOIN (
  SELECT `conversation_id`, MIN(`id`) AS `id`
  FROM `conversation_reports`
  WHERE `status` = 'OPEN'
  GROUP BY `conversation_id`
) AS first_open
  ON first_open.`id` = report.`id`
SET report.`open_key` = report.`conversation_id`
WHERE report.`status` = 'OPEN';

CREATE UNIQUE INDEX `conversation_reports_open_key_key` ON `conversation_reports`(`open_key`);
CREATE INDEX `conversations_buyer_id_last_message_at_updated_at_idx` ON `conversations`(`buyer_id`, `last_message_at`, `updated_at`);
CREATE INDEX `conversations_seller_id_last_message_at_updated_at_idx` ON `conversations`(`seller_id`, `last_message_at`, `updated_at`);
CREATE INDEX `messages_conversation_id_created_at_id_idx` ON `messages`(`conversation_id`, `created_at`, `id`);
