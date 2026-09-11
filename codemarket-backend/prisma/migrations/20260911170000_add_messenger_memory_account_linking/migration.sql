-- CreateTable
CREATE TABLE `messenger_conversations` (
    `id` VARCHAR(191) NOT NULL,
    `page_id` VARCHAR(191) NOT NULL,
    `psid` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NULL,
    `status` ENUM('ACTIVE', 'PAUSED') NOT NULL DEFAULT 'ACTIVE',
    `link_status` ENUM('UNLINKED', 'PENDING', 'LINKED', 'REVOKED') NOT NULL DEFAULT 'UNLINKED',
    `summary` TEXT NULL,
    `summary_updated_at` DATETIME(3) NULL,
    `summary_revision` INTEGER NOT NULL DEFAULT 0,
    `summary_through_message_id` VARCHAR(191) NULL,
    `last_intent` VARCHAR(100) NULL,
    `last_message_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `linked_at` DATETIME(3) NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `messenger_conversations_page_id_psid_key`(`page_id`, `psid`),
    INDEX `messenger_conversations_user_id_link_status_idx`(`user_id`, `link_status`),
    INDEX `messenger_conversations_status_last_message_at_idx`(`status`, `last_message_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `messenger_messages` (
    `id` VARCHAR(191) NOT NULL,
    `conversation_id` VARCHAR(191) NOT NULL,
    `page_id` VARCHAR(191) NOT NULL,
    `messenger_message_id` VARCHAR(191) NULL,
    `direction` ENUM('INBOUND', 'OUTBOUND') NOT NULL,
    `role` ENUM('USER', 'ASSISTANT') NOT NULL,
    `sender_type` ENUM('CUSTOMER', 'AI', 'SYSTEM') NOT NULL,
    `type` VARCHAR(32) NOT NULL DEFAULT 'TEXT',
    `text` TEXT NULL,
    `delivery_status` ENUM('RECEIVED', 'PENDING', 'SENT', 'FAILED') NOT NULL,
    `occurred_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `messenger_messages_page_id_messenger_message_id_key`(`page_id`, `messenger_message_id`),
    INDEX `messenger_messages_conversation_id_created_at_id_idx`(`conversation_id`, `created_at`, `id`),
    INDEX `messenger_messages_delivery_status_created_at_idx`(`delivery_status`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `messenger_account_link_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `conversation_id` VARCHAR(191) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `consumed_at` DATETIME(3) NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `messenger_account_link_tokens_token_hash_key`(`token_hash`),
    INDEX `messenger_account_link_tokens_conversation_id_created_at_idx`(`conversation_id`, `created_at`),
    INDEX `messenger_account_link_tokens_expires_at_idx`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `messenger_conversations` ADD CONSTRAINT `messenger_conversations_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `messenger_messages` ADD CONSTRAINT `messenger_messages_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `messenger_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `messenger_account_link_tokens` ADD CONSTRAINT `messenger_account_link_tokens_conversation_id_fkey` FOREIGN KEY (`conversation_id`) REFERENCES `messenger_conversations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
