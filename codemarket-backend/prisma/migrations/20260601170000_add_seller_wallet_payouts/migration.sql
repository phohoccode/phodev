-- CreateTable
CREATE TABLE `seller_wallets` (
    `id` VARCHAR(191) NOT NULL,
    `seller_id` VARCHAR(191) NOT NULL,
    `total_revenue` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `available_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `pending_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `held_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `withdrawn_balance` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'VND',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `seller_wallets_seller_id_key`(`seller_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `seller_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `seller_id` VARCHAR(191) NOT NULL,
    `wallet_id` VARCHAR(191) NOT NULL,
    `order_id` VARCHAR(191) NULL,
    `order_item_id` VARCHAR(191) NULL,
    `product_id` VARCHAR(191) NULL,
    `payment_id` VARCHAR(191) NULL,
    `gross_amount` DECIMAL(12, 2) NOT NULL,
    `platform_fee` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `net_amount` DECIMAL(12, 2) NOT NULL,
    `type` ENUM('sale', 'payout', 'refund', 'adjustment') NOT NULL,
    `status` ENUM('pending', 'available', 'held', 'paid', 'refunded', 'cancelled') NOT NULL DEFAULT 'pending',
    `available_at` DATETIME(3) NULL,
    `metadata` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `seller_transactions_order_item_id_seller_id_type_key`(`order_item_id`, `seller_id`, `type`),
    INDEX `seller_transactions_seller_id_idx`(`seller_id`),
    INDEX `seller_transactions_wallet_id_idx`(`wallet_id`),
    INDEX `seller_transactions_payment_id_idx`(`payment_id`),
    INDEX `seller_transactions_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payout_requests` (
    `id` VARCHAR(191) NOT NULL,
    `seller_id` VARCHAR(191) NOT NULL,
    `wallet_id` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(12, 2) NOT NULL,
    `status` ENUM('pending', 'approved', 'rejected', 'paid', 'cancelled') NOT NULL DEFAULT 'pending',
    `bank_name` VARCHAR(191) NOT NULL,
    `bank_bin` VARCHAR(191) NULL,
    `bank_account_number` VARCHAR(191) NOT NULL,
    `bank_account_name` VARCHAR(191) NOT NULL,
    `admin_note` TEXT NULL,
    `requested_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `approved_at` DATETIME(3) NULL,
    `rejected_at` DATETIME(3) NULL,
    `paid_at` DATETIME(3) NULL,
    `processed_by_id` VARCHAR(191) NULL,
    `payout_provider` VARCHAR(191) NULL,
    `payout_reference` VARCHAR(191) NULL,
    `idempotency_key` VARCHAR(191) NULL,
    `provider_status` VARCHAR(191) NULL,
    `provider_response` JSON NULL,
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payout_requests_idempotency_key_key`(`idempotency_key`),
    INDEX `payout_requests_seller_id_idx`(`seller_id`),
    INDEX `payout_requests_wallet_id_idx`(`wallet_id`),
    INDEX `payout_requests_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `seller_payout_methods` (
    `id` VARCHAR(191) NOT NULL,
    `seller_id` VARCHAR(191) NOT NULL,
    `bank_name` VARCHAR(191) NOT NULL,
    `bank_bin` VARCHAR(191) NULL,
    `bank_account_number` VARCHAR(191) NOT NULL,
    `bank_account_name` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `seller_payout_methods_seller_id_key`(`seller_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `seller_wallets` ADD CONSTRAINT `seller_wallets_seller_id_fkey` FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seller_transactions` ADD CONSTRAINT `seller_transactions_seller_id_fkey` FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seller_transactions` ADD CONSTRAINT `seller_transactions_wallet_id_fkey` FOREIGN KEY (`wallet_id`) REFERENCES `seller_wallets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seller_transactions` ADD CONSTRAINT `seller_transactions_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seller_transactions` ADD CONSTRAINT `seller_transactions_order_item_id_fkey` FOREIGN KEY (`order_item_id`) REFERENCES `order_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seller_transactions` ADD CONSTRAINT `seller_transactions_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seller_transactions` ADD CONSTRAINT `seller_transactions_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_requests` ADD CONSTRAINT `payout_requests_seller_id_fkey` FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_requests` ADD CONSTRAINT `payout_requests_wallet_id_fkey` FOREIGN KEY (`wallet_id`) REFERENCES `seller_wallets`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_requests` ADD CONSTRAINT `payout_requests_processed_by_id_fkey` FOREIGN KEY (`processed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seller_payout_methods` ADD CONSTRAINT `seller_payout_methods_seller_id_fkey` FOREIGN KEY (`seller_id`) REFERENCES `seller_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
