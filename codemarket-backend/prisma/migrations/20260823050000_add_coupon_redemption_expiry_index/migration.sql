CREATE INDEX `coupon_redemption_status_expires_idx`
ON `coupon_redemptions`(`status`, `expires_at`);
