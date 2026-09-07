-- AlterTable
ALTER TABLE `payout_requests` ADD COLUMN `seller_visible_message` TEXT NULL;

-- AlterTable
ALTER TABLE `user_notifications` MODIFY `type` ENUM('PAYOUT_ISSUE_UPDATED', 'ORDER_PAID', 'ORDER_CANCELLED', 'REFUND_REQUESTED', 'REFUND_APPROVED', 'REFUND_REJECTED', 'REFUND_COMPLETED', 'DISPUTE_OPENED', 'DISPUTE_UPDATED', 'DISPUTE_RESOLVED', 'DISPUTE_REJECTED', 'NEW_SALE', 'PRODUCT_APPROVED', 'PRODUCT_REJECTED', 'PRODUCT_ADMIN_HIDDEN', 'PRODUCT_RESTORED', 'SELLER_APPROVED', 'SELLER_REJECTED', 'SELLER_SUSPENDED', 'SELLER_RESTORED', 'PAYOUT_APPROVED', 'PAYOUT_REJECTED', 'PAYOUT_PAID', 'WALLET_ADJUSTED') NOT NULL;

-- AlterTable
ALTER TABLE `user_email_deliveries` MODIFY `type` ENUM('PAYOUT_ISSUE_UPDATED', 'ORDER_PAID', 'ORDER_CANCELLED', 'REFUND_APPROVED', 'REFUND_REJECTED', 'REFUND_COMPLETED', 'DISPUTE_RESOLVED', 'NEW_SALE', 'SELLER_APPROVED', 'SELLER_REJECTED', 'SELLER_SUSPENDED', 'PRODUCT_REJECTED', 'PRODUCT_ADMIN_HIDDEN', 'DISPUTE_OPENED', 'PAYOUT_APPROVED', 'PAYOUT_REJECTED', 'PAYOUT_PAID', 'WALLET_ADJUSTED') NOT NULL;

-- CreateTable
CREATE TABLE `payout_payment_proofs` (
    `id` VARCHAR(191) NOT NULL,
    `payout_request_id` VARCHAR(191) NOT NULL,
    `storage_key` VARCHAR(191) NOT NULL,
    `original_name` VARCHAR(191) NOT NULL,
    `mime_type` VARCHAR(191) NOT NULL,
    `size` INTEGER NOT NULL,
    `uploaded_by_admin_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `payout_payment_proofs_payout_request_id_key`(`payout_request_id`),
    UNIQUE INDEX `payout_payment_proofs_storage_key_key`(`storage_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payout_issues` (
    `id` VARCHAR(191) NOT NULL,
    `payout_request_id` VARCHAR(191) NOT NULL,
    `status` ENUM('OPEN', 'RESOLVED') NOT NULL DEFAULT 'OPEN',
    `message` TEXT NOT NULL,
    `resolution_note` TEXT NULL,
    `resolved_by_admin_id` VARCHAR(191) NULL,
    `resolved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payout_issues_payout_request_id_key`(`payout_request_id`),
    INDEX `payout_issues_status_created_at_idx`(`status`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `payout_payment_proofs` ADD CONSTRAINT `payout_payment_proofs_uploaded_by_admin_id_fkey` FOREIGN KEY (`uploaded_by_admin_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_payment_proofs` ADD CONSTRAINT `payout_payment_proofs_payout_request_id_fkey` FOREIGN KEY (`payout_request_id`) REFERENCES `payout_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_issues` ADD CONSTRAINT `payout_issues_resolved_by_admin_id_fkey` FOREIGN KEY (`resolved_by_admin_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_issues` ADD CONSTRAINT `payout_issues_payout_request_id_fkey` FOREIGN KEY (`payout_request_id`) REFERENCES `payout_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
