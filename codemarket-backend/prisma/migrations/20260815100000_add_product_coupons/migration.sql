-- Extend the existing coupon table for product-scoped seller coupons.
ALTER TABLE `coupons`
    DROP INDEX `coupons_code_key`,
    ADD COLUMN `product_id` VARCHAR(191) NULL,
    ADD COLUMN `per_user_limit` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `reserved_count` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `is_public` BOOLEAN NOT NULL DEFAULT true,
    ADD UNIQUE INDEX `coupons_product_id_code_key`(`product_id`, `code`),
    ADD INDEX `coupons_product_id_is_active_idx`(`product_id`, `is_active`);

-- Persist the coupon selected for each cart item.
ALTER TABLE `cart_items`
    ADD COLUMN `coupon_id` VARCHAR(191) NULL;

-- Snapshot product-coupon pricing on each order item.
ALTER TABLE `order_items`
    ADD COLUMN `discount_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `coupon_id` VARCHAR(191) NULL,
    ADD COLUMN `coupon_code` VARCHAR(191) NULL,
    ADD COLUMN `coupon_type` ENUM('fixed', 'percent') NULL,
    ADD COLUMN `coupon_value` DECIMAL(12, 2) NULL;

-- Track every reservation and consumption for auditability and idempotency.
CREATE TABLE `coupon_redemptions` (
    `id` VARCHAR(191) NOT NULL,
    `coupon_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `order_item_id` VARCHAR(191) NOT NULL,
    `status` ENUM('reserved', 'consumed', 'released', 'expired') NOT NULL DEFAULT 'reserved',
    `discount_amount` DECIMAL(12, 2) NOT NULL,
    `reserved_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NOT NULL,
    `consumed_at` DATETIME(3) NULL,
    `released_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `coupon_redemptions_order_item_id_key`(`order_item_id`),
    INDEX `coupon_redemptions_coupon_id_status_expires_at_idx`(`coupon_id`, `status`, `expires_at`),
    INDEX `coupon_redemptions_coupon_id_user_id_status_idx`(`coupon_id`, `user_id`, `status`),
    INDEX `coupon_redemptions_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Atomic per-account counters avoid concurrent overuse without browser state.
CREATE TABLE `coupon_user_usages` (
    `coupon_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `reserved_count` INTEGER NOT NULL DEFAULT 0,
    `used_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `coupon_user_usages_user_id_idx`(`user_id`),
    PRIMARY KEY (`coupon_id`, `user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `coupons`
    ADD CONSTRAINT `coupons_product_id_fkey`
    FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `cart_items`
    ADD CONSTRAINT `cart_items_coupon_id_fkey`
    FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `order_items`
    ADD CONSTRAINT `order_items_coupon_id_fkey`
    FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `coupon_redemptions`
    ADD CONSTRAINT `coupon_redemptions_coupon_id_fkey`
    FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `coupon_redemptions_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `coupon_redemptions_order_id_fkey`
    FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `coupon_redemptions_order_item_id_fkey`
    FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `coupon_user_usages`
    ADD CONSTRAINT `coupon_user_usages_coupon_id_fkey`
    FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `coupon_user_usages_user_id_fkey`
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
