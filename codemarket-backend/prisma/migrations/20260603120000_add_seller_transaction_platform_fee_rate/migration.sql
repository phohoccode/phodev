ALTER TABLE `seller_transactions`
  ADD COLUMN `platform_fee_rate` DECIMAL(5, 2) NOT NULL DEFAULT 0;
