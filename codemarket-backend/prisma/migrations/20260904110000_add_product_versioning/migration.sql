-- Phase 2 models one immutable release as one ProductFile. Existing inactive
-- rows are metadata-only legacy records because their R2 objects may already
-- have been cleaned up; only the current retained source is backfilled as a
-- downloadable 1.0.0 (or its existing valid SemVer value).

ALTER TABLE `product_files`
  ADD COLUMN `changelog` TEXT NULL,
  ADD COLUMN `published_at` DATETIME(3) NULL;

ALTER TABLE `products`
  ADD COLUMN `current_product_file_id` VARCHAR(191) NULL;

ALTER TABLE `order_items`
  ADD COLUMN `product_file_id` VARCHAR(191) NULL;

CREATE TEMPORARY TABLE `_phase2_current_product_files` (
  `id` VARCHAR(191) NOT NULL,
  `product_id` VARCHAR(191) NOT NULL,
  `initial_version` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `_phase2_current_product_files_product_id_key` (`product_id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `_phase2_current_product_files` (`id`, `product_id`, `initial_version`)
SELECT
  pf.`id`,
  pf.`product_id`,
  CASE
    WHEN TRIM(COALESCE(pf.`version`, '')) REGEXP '^[0-9]+\\.[0-9]+\\.[0-9]+$'
      THEN TRIM(pf.`version`)
    ELSE '1.0.0'
  END
FROM `product_files` pf
WHERE pf.`is_active` = true
  AND pf.`deleted_at` IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM `product_files` newer
    WHERE newer.`product_id` = pf.`product_id`
      AND newer.`is_active` = true
      AND newer.`deleted_at` IS NULL
      AND (
        newer.`created_at` > pf.`created_at`
        OR (newer.`created_at` = pf.`created_at` AND newer.`id` > pf.`id`)
      )
  );

UPDATE `product_files`
SET `is_active` = false,
    `version` = NULL,
    `published_at` = NULL;

UPDATE `product_files` pf
INNER JOIN `_phase2_current_product_files` current_file
  ON current_file.`id` = pf.`id`
SET pf.`is_active` = true,
    pf.`version` = current_file.`initial_version`,
    pf.`published_at` = pf.`created_at`;

UPDATE `products` product
INNER JOIN `_phase2_current_product_files` current_file
  ON current_file.`product_id` = product.`id`
SET product.`current_product_file_id` = current_file.`id`;

-- Existing orders cannot recover the exact historical artifact after the old
-- replacement lifecycle deleted prior R2 objects. Snapshot the retained
-- current source at migration time to preserve the pre-versioning behavior.
UPDATE `order_items` item
INNER JOIN `products` product ON product.`id` = item.`product_id`
SET item.`product_file_id` = product.`current_product_file_id`
WHERE product.`current_product_file_id` IS NOT NULL;

DROP TEMPORARY TABLE `_phase2_current_product_files`;

CREATE UNIQUE INDEX `products_current_product_file_id_key`
  ON `products`(`current_product_file_id`);
CREATE INDEX `product_files_product_id_is_active_idx`
  ON `product_files`(`product_id`, `is_active`);
CREATE UNIQUE INDEX `product_files_product_id_version_key`
  ON `product_files`(`product_id`, `version`);
CREATE INDEX `order_items_product_file_id_idx`
  ON `order_items`(`product_file_id`);

ALTER TABLE `products`
  ADD CONSTRAINT `products_current_product_file_id_fkey`
  FOREIGN KEY (`current_product_file_id`) REFERENCES `product_files`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `order_items`
  ADD CONSTRAINT `order_items_product_file_id_fkey`
  FOREIGN KEY (`product_file_id`) REFERENCES `product_files`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;
