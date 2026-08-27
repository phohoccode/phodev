CREATE TABLE `user_notification_preferences` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `category` ENUM('ORDERS_AND_PAYMENTS','REFUNDS_AND_DISPUTES','SELLER_SALES','SELLER_ACCOUNT','PRODUCT_MODERATION','PAYOUTS') NOT NULL,
  `email_enabled` BOOLEAN NOT NULL DEFAULT true,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `user_notification_preferences_user_id_category_key`(`user_id`, `category`),
  INDEX `user_notification_preferences_user_id_idx`(`user_id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `user_notification_preferences_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
