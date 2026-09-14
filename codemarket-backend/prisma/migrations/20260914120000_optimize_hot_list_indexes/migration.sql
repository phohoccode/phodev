-- Add only the composite indexes used by the current high-traffic list shapes.
CREATE INDEX `products_status_deleted_created_id_idx`
  ON `products`(`status`, `deleted_at`, `created_at`, `id`);

CREATE INDEX `orders_user_deleted_created_id_idx`
  ON `orders`(`user_id`, `deleted_at`, `created_at`, `id`);

CREATE INDEX `seller_tx_seller_created_id_idx`
  ON `seller_transactions`(`seller_id`, `created_at`, `id`);

CREATE INDEX `payout_seller_requested_id_idx`
  ON `payout_requests`(`seller_id`, `requested_at`, `id`);
