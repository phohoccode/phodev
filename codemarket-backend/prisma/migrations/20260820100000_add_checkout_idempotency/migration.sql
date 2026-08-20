ALTER TABLE `orders`
  ADD COLUMN `checkout_key` VARCHAR(80) NULL,
  ADD UNIQUE INDEX `orders_user_id_checkout_key_key`(`user_id`, `checkout_key`);

ALTER TABLE `payments`
  ADD COLUMN `intent_key` VARCHAR(191) NULL,
  ADD UNIQUE INDEX `payments_intent_key_key`(`intent_key`);
