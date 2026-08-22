CREATE TABLE `admin_notification_deliveries` (
  `id` VARCHAR(191) NOT NULL,
  `event_type` VARCHAR(100) NOT NULL,
  `entity_id` VARCHAR(191) NOT NULL,
  `idempotency_key` VARCHAR(191) NOT NULL,
  `recipient` VARCHAR(320) NULL,
  `subject` VARCHAR(255) NOT NULL,
  `status` ENUM('PENDING', 'SENT', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `sent_at` DATETIME(3) NULL,
  `last_error` VARCHAR(1000) NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `admin_notification_deliveries_idempotency_key_key`(`idempotency_key`),
  INDEX `admin_notification_deliveries_event_type_entity_id_idx`(`event_type`, `entity_id`),
  INDEX `admin_notification_deliveries_status_created_at_idx`(`status`, `created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
