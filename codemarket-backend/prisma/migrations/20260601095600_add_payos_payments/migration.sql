-- AlterTable
ALTER TABLE `payments`
  MODIFY `method` ENUM('mock', 'payos', 'vnpay', 'momo', 'paypal') NOT NULL DEFAULT 'mock',
  MODIFY `status` ENUM('pending', 'success', 'failed', 'cancelled') NOT NULL DEFAULT 'pending',
  ADD COLUMN `provider` VARCHAR(191) NULL,
  ADD COLUMN `provider_transaction_id` VARCHAR(191) NULL,
  ADD COLUMN `order_code` VARCHAR(191) NULL,
  ADD COLUMN `checkout_url` TEXT NULL,
  ADD COLUMN `qr_code` TEXT NULL,
  ADD COLUMN `expired_at` DATETIME(3) NULL,
  ADD COLUMN `raw_webhook` JSON NULL;

-- CreateIndex
CREATE UNIQUE INDEX `payments_order_code_key` ON `payments`(`order_code`);
