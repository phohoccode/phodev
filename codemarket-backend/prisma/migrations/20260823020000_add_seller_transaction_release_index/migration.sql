CREATE INDEX `seller_tx_type_status_available_idx`
ON `seller_transactions`(`type`, `status`, `available_at`);
