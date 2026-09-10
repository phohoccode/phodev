ALTER TABLE `shop_follows`
    ADD COLUMN `notify_new_products` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `notify_vouchers` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `new_products_enabled_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `vouchers_enabled_at` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

UPDATE `shop_follows`
SET `new_products_enabled_at` = `created_at`,
    `vouchers_enabled_at` = `created_at`;

CREATE INDEX `shop_follows_follower_id_created_at_id_idx`
    ON `shop_follows`(`follower_id`, `created_at`, `id`);
