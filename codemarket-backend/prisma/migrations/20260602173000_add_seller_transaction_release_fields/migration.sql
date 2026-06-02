ALTER TABLE `seller_transactions`
  ADD COLUMN `released_at` DATETIME(3) NULL,
  ADD COLUMN `released_by_admin_id` VARCHAR(191) NULL;
