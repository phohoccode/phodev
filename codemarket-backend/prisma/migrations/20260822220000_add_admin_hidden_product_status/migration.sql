-- Keep the legacy `hidden` value as the seller-controlled hidden state and add
-- a distinct server-authoritative moderation lock for future Admin actions.
ALTER TABLE `products`
  MODIFY `status` ENUM(
    'draft',
    'pending',
    'approved',
    'rejected',
    'hidden',
    'admin_hidden'
  ) NOT NULL DEFAULT 'draft';

-- Backfill only historical rows for which an Admin hide is supported by audit
-- evidence and has not subsequently been released by an Admin action. Rows
-- without reliable evidence remain `hidden` so legacy seller-hidden products
-- are not incorrectly locked.
UPDATE `products` AS `product`
SET `product`.`status` = 'admin_hidden'
WHERE `product`.`status` = 'hidden'
  AND (
    EXISTS (
      SELECT 1
      FROM `audit_logs` AS `hide_event`
      WHERE `hide_event`.`entity_type` = 'product'
        AND `hide_event`.`entity_id` = `product`.`id`
        AND `hide_event`.`action` = 'admin.product.hide'
        AND NOT EXISTS (
          SELECT 1
          FROM `audit_logs` AS `release_event`
          WHERE `release_event`.`entity_type` = 'product'
            AND `release_event`.`entity_id` = `product`.`id`
            AND `release_event`.`action` IN (
              'admin.product.show',
              'admin.product.approve',
              'admin.product.reject'
            )
            AND `release_event`.`created_at` > `hide_event`.`created_at`
        )
    )
    OR EXISTS (
      SELECT 1
      FROM `audit_logs` AS `report_hide_event`
      INNER JOIN `product_reports` AS `report`
        ON `report`.`id` = `report_hide_event`.`entity_id`
      WHERE `report_hide_event`.`entity_type` = 'product_report'
        AND `report_hide_event`.`action` = 'admin.product_report.hide_product'
        AND `report`.`product_id` = `product`.`id`
        AND NOT EXISTS (
          SELECT 1
          FROM `audit_logs` AS `release_event`
          WHERE `release_event`.`entity_type` = 'product'
            AND `release_event`.`entity_id` = `product`.`id`
            AND `release_event`.`action` IN (
              'admin.product.show',
              'admin.product.approve',
              'admin.product.reject'
            )
            AND `release_event`.`created_at` > `report_hide_event`.`created_at`
        )
    )
  );
