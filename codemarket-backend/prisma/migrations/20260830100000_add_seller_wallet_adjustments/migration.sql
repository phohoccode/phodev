  -- CreateTable
CREATE TABLE `seller_wallet_adjustments` (
  `id` VARCHAR(191) NOT NULL,
  `seller_id` VARCHAR(191) NOT NULL,
  `wallet_id` VARCHAR(191) NOT NULL,
  `direction` ENUM('CREDIT', 'DEBIT') NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `balance_before` DECIMAL(12,2) NOT NULL,
  `balance_after` DECIMAL(12,2) NOT NULL,
  `reason` ENUM('MANUAL_RECONCILIATION', 'REFUND_RECONCILIATION', 'PAYOUT_RECONCILIATION', 'TRANSACTION_CORRECTION', 'OTHER') NOT NULL,
  `note` TEXT NOT NULL,
  `reference_type` ENUM('REFUND', 'DISPUTE', 'PAYOUT', 'ORDER', 'SELLER_TRANSACTION', 'OTHER') NULL,
  `reference_id` VARCHAR(191) NULL,
  `performed_by_admin_id` VARCHAR(191) NOT NULL,
  `idempotency_key` VARCHAR(191) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `seller_wallet_adjustments_idempotency_key_key`(`idempotency_key`),
  INDEX `seller_wallet_adjustments_seller_id_created_at_idx`(`seller_id`, `created_at`),
  INDEX `seller_wallet_adjustments_wallet_id_created_at_idx`(`wallet_id`, `created_at`),
  INDEX `seller_wallet_adjustments_performed_by_admin_id_idx`(`performed_by_admin_id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `seller_wallet_adjustments_seller_id_fkey` FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `seller_wallet_adjustments_wallet_id_fkey` FOREIGN KEY (`wallet_id`) REFERENCES `seller_wallets` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `seller_wallet_adjustments_performed_by_admin_id_fkey` FOREIGN KEY (`performed_by_admin_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
