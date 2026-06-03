CREATE TABLE `announcements` (
  `id` VARCHAR(191) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `content` TEXT NOT NULL,
  `type` ENUM('INFO', 'WARNING', 'SUCCESS', 'ERROR') NOT NULL DEFAULT 'INFO',
  `is_active` BOOLEAN NOT NULL DEFAULT true,
  `starts_at` DATETIME(3) NULL,
  `ends_at` DATETIME(3) NULL,
  `created_by_id` VARCHAR(191) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `announcements_created_by_id_idx` ON `announcements`(`created_by_id`);
CREATE INDEX `announcements_is_active_idx` ON `announcements`(`is_active`);
CREATE INDEX `announcements_starts_at_idx` ON `announcements`(`starts_at`);
CREATE INDEX `announcements_ends_at_idx` ON `announcements`(`ends_at`);

ALTER TABLE `announcements`
  ADD CONSTRAINT `announcements_created_by_id_fkey`
  FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
