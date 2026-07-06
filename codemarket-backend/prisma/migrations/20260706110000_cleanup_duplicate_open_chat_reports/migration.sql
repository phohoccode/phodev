-- Keep one OPEN chat report per conversation without deleting historical reports.
-- Older OPEN report stays OPEN; duplicate OPEN reports are moved to PROCESSING.
UPDATE `conversation_reports` AS report
JOIN (
  SELECT duplicate.`id`
  FROM `conversation_reports` AS duplicate
  JOIN `conversation_reports` AS keep_report
    ON keep_report.`conversation_id` = duplicate.`conversation_id`
   AND keep_report.`status` = 'OPEN'
   AND duplicate.`status` = 'OPEN'
   AND (
     keep_report.`created_at` < duplicate.`created_at`
     OR (
       keep_report.`created_at` = duplicate.`created_at`
       AND keep_report.`id` < duplicate.`id`
     )
   )
  GROUP BY duplicate.`id`
) AS duplicate_open_reports
  ON duplicate_open_reports.`id` = report.`id`
SET
  report.`status` = 'PROCESSING',
  report.`open_key` = NULL,
  report.`admin_note` = CASE
    WHEN report.`admin_note` IS NULL OR report.`admin_note` = ''
      THEN '[System] Duplicate OPEN report moved to PROCESSING during cleanup migration.'
    ELSE CONCAT(
      report.`admin_note`,
      '\n[System] Duplicate OPEN report moved to PROCESSING during cleanup migration.'
    )
  END;
