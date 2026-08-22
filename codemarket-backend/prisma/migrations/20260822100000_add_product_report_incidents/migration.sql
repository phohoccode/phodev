CREATE TABLE `product_report_incidents` (
  `id` VARCHAR(191) NOT NULL,
  `product_id` VARCHAR(191) NOT NULL,
  `active_key` VARCHAR(191) NULL,
  `first_report_id` VARCHAR(191) NULL,
  `active_report_count` INTEGER NOT NULL DEFAULT 0,
  `high_risk_detected` BOOLEAN NOT NULL DEFAULT false,
  `first_reported_at` DATETIME(3) NOT NULL,
  `last_reported_at` DATETIME(3) NOT NULL,
  `closed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `product_report_incidents_active_key_key`(`active_key`),
  INDEX `product_report_incidents_product_id_closed_at_idx`(`product_id`, `closed_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `product_reports`
  ADD COLUMN `incident_id` VARCHAR(191) NULL,
  ADD INDEX `product_reports_incident_id_status_idx`(`incident_id`, `status`);

INSERT INTO `product_report_incidents` (
  `id`,
  `product_id`,
  `active_key`,
  `first_report_id`,
  `active_report_count`,
  `high_risk_detected`,
  `first_reported_at`,
  `last_reported_at`,
  `closed_at`,
  `created_at`,
  `updated_at`
)
SELECT
  CONCAT('pri_', MD5(active_reports.`product_id`)),
  active_reports.`product_id`,
  active_reports.`product_id`,
  (
    SELECT first_report.`id`
    FROM `product_reports` AS first_report
    WHERE first_report.`product_id` = active_reports.`product_id`
      AND first_report.`status` IN ('pending', 'reviewing')
    ORDER BY first_report.`created_at` ASC, first_report.`id` ASC
    LIMIT 1
  ),
  COUNT(*),
  MAX(active_reports.`reason` IN ('copyright', 'spam_or_scam')),
  MIN(active_reports.`created_at`),
  MAX(active_reports.`created_at`),
  NULL,
  MIN(active_reports.`created_at`),
  CURRENT_TIMESTAMP(3)
FROM `product_reports` AS active_reports
WHERE active_reports.`status` IN ('pending', 'reviewing')
GROUP BY active_reports.`product_id`;

UPDATE `product_reports` AS reports
INNER JOIN `product_report_incidents` AS incidents
  ON incidents.`product_id` = reports.`product_id`
  AND incidents.`active_key` = reports.`product_id`
SET reports.`incident_id` = incidents.`id`
WHERE reports.`status` IN ('pending', 'reviewing');

ALTER TABLE `product_report_incidents`
  ADD CONSTRAINT `product_report_incidents_product_id_fkey`
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `product_reports`
  ADD CONSTRAINT `product_reports_incident_id_fkey`
  FOREIGN KEY (`incident_id`) REFERENCES `product_report_incidents`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
