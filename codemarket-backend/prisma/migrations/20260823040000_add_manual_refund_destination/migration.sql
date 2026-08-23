ALTER TABLE `refunds`
    ADD COLUMN `refund_method` ENUM('ORIGINAL_PAYMENT', 'MANUAL_BANK_TRANSFER') NULL,
    ADD COLUMN `refund_bank_code` VARCHAR(20) NULL,
    ADD COLUMN `refund_bank_name` VARCHAR(120) NULL,
    ADD COLUMN `refund_account_number` VARCHAR(50) NULL,
    ADD COLUMN `refund_account_name` VARCHAR(150) NULL;
