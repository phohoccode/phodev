ALTER TABLE `user_email_deliveries`
    MODIFY `type` ENUM(
        'SHOP_NEW_PRODUCT',
        'SHOP_NEW_VOUCHER',
        'SHOP_ACTIVITY_DIGEST',
        'PAYOUT_ISSUE_UPDATED',
        'ORDER_PAID',
        'ORDER_CANCELLED',
        'REFUND_APPROVED',
        'REFUND_REJECTED',
        'REFUND_COMPLETED',
        'DISPUTE_RESOLVED',
        'NEW_SALE',
        'SELLER_APPROVED',
        'SELLER_REJECTED',
        'SELLER_SUSPENDED',
        'PRODUCT_REJECTED',
        'PRODUCT_ADMIN_HIDDEN',
        'DISPUTE_OPENED',
        'PAYOUT_APPROVED',
        'PAYOUT_REJECTED',
        'PAYOUT_PAID',
        'WALLET_ADJUSTED'
    ) NOT NULL,
    ADD COLUMN `send_started_at` DATETIME(3) NULL,
    ADD COLUMN `send_attempt_id` VARCHAR(191) NULL,
    ADD COLUMN `message_id` VARCHAR(255) NULL;

CREATE TABLE `shop_follow_email_digest_items` (
    `id` VARCHAR(191) NOT NULL,
    `delivery_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `type` ENUM('SHOP_NEW_PRODUCT', 'SHOP_NEW_VOUCHER') NOT NULL,
    `seller_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(191) NULL,
    `voucher_id` VARCHAR(191) NULL,
    `entity_title` VARCHAR(255) NOT NULL,
    `entity_slug` VARCHAR(191) NOT NULL,
    `occurred_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `shop_digest_item_user_event_key`(`user_id`, `event_id`),
    INDEX `shop_digest_item_delivery_id_idx`(`delivery_id`, `id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `shop_digest_item_delivery_fkey`
      FOREIGN KEY (`delivery_id`) REFERENCES `user_email_deliveries`(`id`)
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `shop_digest_item_user_fkey`
      FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
      ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
