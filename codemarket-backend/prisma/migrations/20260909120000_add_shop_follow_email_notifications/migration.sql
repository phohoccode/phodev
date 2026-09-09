ALTER TABLE `shop_follows`
    ADD COLUMN `email_enabled` BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE `shop_activity_events`
    ADD COLUMN `email_fanout_enabled` BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE `user_email_deliveries`
    MODIFY `type` ENUM(
        'SHOP_NEW_PRODUCT',
        'SHOP_NEW_VOUCHER',
        'PAYOUT_ISSUE_UPDATED',
        'ORDER_PAID',
        'ORDER_CANCELLED',
        'REFUND_APPROVED',
        'REFUND_REJECTED',
        'REFUND_COMPLETED',
        'DISPUTE_RESOLVED',
        'NEW_SALE',
        'SELLER_APPROVED',
        'SELLER_REJECTED',
        'SELLER_SUSPENDED',
        'PRODUCT_REJECTED',
        'PRODUCT_ADMIN_HIDDEN',
        'DISPUTE_OPENED',
        'PAYOUT_APPROVED',
        'PAYOUT_REJECTED',
        'PAYOUT_PAID',
        'WALLET_ADJUSTED'
    ) NOT NULL;
