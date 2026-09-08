-- AlterTable
ALTER TABLE `products` ADD COLUMN `first_published_at` DATETIME(3) NULL;

-- Existing approved/hidden products are historical publications. This baseline is
-- deliberately non-deliverable: no outbox rows are created by this migration.
UPDATE `products`
SET `first_published_at` = COALESCE(`published_at`, `approved_at`, `created_at`)
WHERE `status` IN ('approved', 'hidden', 'admin_hidden');

-- AlterTable
ALTER TABLE `coupons` ADD COLUMN `first_active_at` DATETIME(3) NULL;

-- Every pre-Phase-2 voucher is marked as historical, including currently disabled
-- vouchers, so later edits/reactivation cannot look like a new campaign.
UPDATE `coupons`
SET `first_active_at` = COALESCE(`starts_at`, `created_at`);

-- AlterTable
ALTER TABLE `user_notifications` MODIFY `type` ENUM('SHOP_NEW_PRODUCT', 'SHOP_NEW_VOUCHER', 'PAYOUT_ISSUE_UPDATED', 'ORDER_PAID', 'ORDER_CANCELLED', 'REFUND_REQUESTED', 'REFUND_APPROVED', 'REFUND_REJECTED', 'REFUND_COMPLETED', 'DISPUTE_OPENED', 'DISPUTE_UPDATED', 'DISPUTE_RESOLVED', 'DISPUTE_REJECTED', 'NEW_SALE', 'PRODUCT_APPROVED', 'PRODUCT_REJECTED', 'PRODUCT_ADMIN_HIDDEN', 'PRODUCT_RESTORED', 'SELLER_APPROVED', 'SELLER_REJECTED', 'SELLER_SUSPENDED', 'SELLER_RESTORED', 'PAYOUT_APPROVED', 'PAYOUT_REJECTED', 'PAYOUT_PAID', 'WALLET_ADJUSTED') NOT NULL;

-- CreateTable
CREATE TABLE `shop_activity_events` (
    `id` VARCHAR(191) NOT NULL,
    `type` ENUM('SHOP_NEW_PRODUCT', 'SHOP_NEW_VOUCHER') NOT NULL,
    `seller_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(191) NULL,
    `voucher_id` VARCHAR(191) NULL,
    `seller_name` VARCHAR(255) NOT NULL,
    `entity_title` VARCHAR(255) NOT NULL,
    `entity_slug` VARCHAR(191) NOT NULL,
    `occurred_at` DATETIME(3) NOT NULL,
    `idempotency_key` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `last_processed_follow_id` VARCHAR(191) NULL,
    `processed_count` INTEGER NOT NULL DEFAULT 0,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `max_attempts` INTEGER NOT NULL DEFAULT 8,
    `next_attempt_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `locked_at` DATETIME(3) NULL,
    `locked_by` VARCHAR(191) NULL,
    `last_error` VARCHAR(1000) NULL,
    `completed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `shop_activity_events_idempotency_key_key`(`idempotency_key`),
    INDEX `shop_activity_status_next_created_idx`(`status`, `next_attempt_at`, `created_at`),
    INDEX `shop_activity_status_locked_idx`(`status`, `locked_at`),
    INDEX `shop_activity_seller_occurred_idx`(`seller_id`, `occurred_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `shop_follows_seller_id_id_idx` ON `shop_follows`(`seller_id`, `id`);

-- AddForeignKey
ALTER TABLE `shop_activity_events` ADD CONSTRAINT `shop_activity_events_seller_id_fkey` FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
