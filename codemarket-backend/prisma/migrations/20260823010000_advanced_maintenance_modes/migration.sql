ALTER TABLE `maintenance_settings`
  ADD COLUMN `mode` ENUM('OFF', 'HARD', 'READ_ONLY', 'PARTIAL') NOT NULL DEFAULT 'OFF',
  ADD COLUMN `blocked_scopes` JSON NULL;

-- Phase 1-3 treated schedule fields as display-only metadata. Preserve the
-- current effective state without reinterpreting stale historical windows.
UPDATE `maintenance_settings`
SET
  `mode` = IF(`enabled`, 'HARD', 'OFF'),
  `starts_at` = NULL,
  `ends_at` = NULL,
  `blocked_scopes` = JSON_ARRAY();
