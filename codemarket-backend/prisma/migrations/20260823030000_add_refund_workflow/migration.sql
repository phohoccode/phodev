CREATE TABLE `refunds` (
  `id` VARCHAR(191) NOT NULL,
  `idempotency_key` VARCHAR(191) NOT NULL,
  `order_id` VARCHAR(191) NOT NULL,
  `order_item_id` VARCHAR(191) NOT NULL,
  `payment_id` VARCHAR(191) NOT NULL,
  `buyer_id` VARCHAR(191) NOT NULL,
  `seller_id` VARCHAR(191) NOT NULL,
  `dispute_id` VARCHAR(191) NULL,
  `source_transaction_id` VARCHAR(191) NULL,
  `ledger_transaction_id` VARCHAR(191) NULL,
  `amount` DECIMAL(12, 2) NOT NULL,
  `seller_amount` DECIMAL(12, 2) NOT NULL DEFAULT 0,
  `platform_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
  `reason` TEXT NOT NULL,
  `status` ENUM('REQUESTED', 'APPROVED', 'COMPLETED', 'REJECTED', 'FAILED') NOT NULL DEFAULT 'REQUESTED',
  `source` ENUM('BUYER_REQUEST', 'DISPUTE', 'LATE_PAYMENT', 'ADMIN') NOT NULL DEFAULT 'BUYER_REQUEST',
  `wallet_status` ENUM('HELD', 'MANUAL_REQUIRED', 'REVERSED', 'RELEASED') NOT NULL,
  `seller_status_before_hold` ENUM('pending', 'available', 'held', 'paid', 'refunded', 'cancelled') NULL,
  `seller_released_at_before_hold` DATETIME(3) NULL,
  `provider` VARCHAR(50) NOT NULL DEFAULT 'manual',
  `provider_refund_id` VARCHAR(191) NULL,
  `provider_status` VARCHAR(100) NULL,
  `admin_note` TEXT NULL,
  `failure_reason` TEXT NULL,
  `metadata` JSON NULL,
  `requested_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `reviewed_at` DATETIME(3) NULL,
  `completed_at` DATETIME(3) NULL,
  `rejected_at` DATETIME(3) NULL,
  `processed_by_id` VARCHAR(191) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `refunds_idempotency_key_key`(`idempotency_key`),
  UNIQUE INDEX `refunds_order_item_id_key`(`order_item_id`),
  UNIQUE INDEX `refunds_dispute_id_key`(`dispute_id`),
  UNIQUE INDEX `refunds_source_transaction_id_key`(`source_transaction_id`),
  UNIQUE INDEX `refunds_ledger_transaction_id_key`(`ledger_transaction_id`),
  UNIQUE INDEX `refunds_provider_refund_id_key`(`provider_refund_id`),
  INDEX `refunds_order_id_idx`(`order_id`),
  INDEX `refunds_payment_id_idx`(`payment_id`),
  INDEX `refunds_buyer_id_idx`(`buyer_id`),
  INDEX `refunds_seller_id_idx`(`seller_id`),
  INDEX `refunds_status_created_at_idx`(`status`, `created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `refunds`
  ADD CONSTRAINT `refunds_order_id_fkey`
    FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_order_item_id_fkey`
    FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_payment_id_fkey`
    FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_buyer_id_fkey`
    FOREIGN KEY (`buyer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_seller_id_fkey`
    FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_dispute_id_fkey`
    FOREIGN KEY (`dispute_id`) REFERENCES `disputes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_source_transaction_id_fkey`
    FOREIGN KEY (`source_transaction_id`) REFERENCES `seller_transactions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_ledger_transaction_id_fkey`
    FOREIGN KEY (`ledger_transaction_id`) REFERENCES `seller_transactions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `refunds_processed_by_id_fkey`
    FOREIGN KEY (`processed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
