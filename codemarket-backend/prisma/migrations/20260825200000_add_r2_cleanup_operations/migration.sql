ALTER TABLE `r2_cleanup_jobs`
  ADD COLUMN `manual_retry_count` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `last_manual_retry_at` DATETIME(3) NULL,
  ADD COLUMN `last_manual_retry_by` VARCHAR(191) NULL;

CREATE INDEX `r2_cleanup_status_updated_idx`
  ON `r2_cleanup_jobs`(`status`, `updated_at`);

CREATE INDEX `r2_cleanup_status_created_idx`
  ON `r2_cleanup_jobs`(`status`, `created_at`);

CREATE INDEX `r2_cleanup_bucket_status_updated_idx`
  ON `r2_cleanup_jobs`(`logical_bucket`, `status`, `updated_at`);
