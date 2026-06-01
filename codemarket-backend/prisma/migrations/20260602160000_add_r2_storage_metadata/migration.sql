ALTER TABLE `seller_profiles`
  ADD COLUMN `avatar_storage_key` VARCHAR(191) NULL,
  ADD COLUMN `avatar_bucket` VARCHAR(191) NULL;

ALTER TABLE `product_images`
  ADD COLUMN `storage_driver` VARCHAR(191) NULL,
  ADD COLUMN `bucket` VARCHAR(191) NULL,
  ADD COLUMN `storage_key` VARCHAR(191) NULL,
  ADD COLUMN `original_name` VARCHAR(191) NULL,
  ADD COLUMN `mime_type` VARCHAR(191) NULL,
  ADD COLUMN `size` INTEGER NULL;

ALTER TABLE `product_files`
  ADD COLUMN `storage_driver` VARCHAR(191) NULL,
  ADD COLUMN `bucket` VARCHAR(191) NULL,
  ADD COLUMN `storage_key` VARCHAR(191) NULL;
