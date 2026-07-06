CREATE TABLE `quick_replies` (
  `id` VARCHAR(191) NOT NULL,
  `seller_id` VARCHAR(191) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `content` TEXT NOT NULL,
  `sort_order` INTEGER NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `quick_replies_seller_id_idx` ON `quick_replies`(`seller_id`);
CREATE INDEX `quick_replies_sort_order_idx` ON `quick_replies`(`sort_order`);

ALTER TABLE `quick_replies`
  ADD CONSTRAINT `quick_replies_seller_id_fkey`
  FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
