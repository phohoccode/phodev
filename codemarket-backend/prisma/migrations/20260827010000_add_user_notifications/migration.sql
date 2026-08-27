CREATE TABLE `user_notifications` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `type` ENUM('ORDER_PAID', 'ORDER_CANCELLED', 'REFUND_REQUESTED', 'REFUND_APPROVED', 'REFUND_REJECTED', 'REFUND_COMPLETED', 'DISPUTE_OPENED', 'DISPUTE_UPDATED', 'DISPUTE_RESOLVED', 'DISPUTE_REJECTED', 'NEW_SALE', 'PRODUCT_APPROVED', 'PRODUCT_REJECTED', 'PRODUCT_ADMIN_HIDDEN', 'PRODUCT_RESTORED', 'SELLER_APPROVED', 'SELLER_REJECTED', 'SELLER_SUSPENDED', 'SELLER_RESTORED', 'PAYOUT_APPROVED', 'PAYOUT_REJECTED', 'PAYOUT_PAID') NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `message` TEXT NOT NULL,
    `href` VARCHAR(500) NULL,
    `entity_type` VARCHAR(100) NULL,
    `entity_id` VARCHAR(191) NULL,
    `priority` ENUM('LOW', 'NORMAL', 'HIGH') NOT NULL DEFAULT 'NORMAL',
    `read_at` DATETIME(3) NULL,
    `dedupe_key` VARCHAR(191) NULL,
    `metadata` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_notifications_dedupe_key_key`(`dedupe_key`),
    INDEX `user_notifications_user_created_idx`(`user_id`, `created_at`),
    INDEX `user_notifications_user_read_created_idx`(`user_id`, `read_at`, `created_at`),
    PRIMARY KEY (`id`),
    CONSTRAINT `user_notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
