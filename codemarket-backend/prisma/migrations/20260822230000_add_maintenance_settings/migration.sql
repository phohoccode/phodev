CREATE TABLE `maintenance_settings` (
  `key` VARCHAR(32) NOT NULL DEFAULT 'global',
  `enabled` BOOLEAN NOT NULL DEFAULT false,
  `message` VARCHAR(1000) NULL,
  `starts_at` DATETIME(3) NULL,
  `ends_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
