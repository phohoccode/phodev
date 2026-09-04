ALTER TABLE `seller_transactions`
  ADD COLUMN `payout_request_id` VARCHAR(191) NULL;

CREATE UNIQUE INDEX `seller_transactions_payout_request_id_key`
  ON `seller_transactions`(`payout_request_id`);

ALTER TABLE `seller_transactions`
  ADD CONSTRAINT `seller_transactions_payout_request_id_fkey`
  FOREIGN KEY (`payout_request_id`) REFERENCES `payout_requests`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;
