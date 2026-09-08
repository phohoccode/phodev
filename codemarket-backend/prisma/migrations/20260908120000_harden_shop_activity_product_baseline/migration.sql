-- A legacy product can currently be pending/rejected/deleted after having been
-- public (for example, when a seller uploads a new source version). Preserve that
-- history so a later approval cannot emit a retrospective "new product" event.
UPDATE `products`
SET `first_published_at` = COALESCE(`published_at`, `approved_at`, `created_at`)
WHERE `first_published_at` IS NULL
  AND (`published_at` IS NOT NULL OR `approved_at` IS NOT NULL);
