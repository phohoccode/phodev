-- DropForeignKey
ALTER TABLE `shop_follow_email_digest_items` DROP FOREIGN KEY `shop_digest_item_delivery_fkey`;

-- DropForeignKey
ALTER TABLE `shop_follow_email_digest_items` DROP FOREIGN KEY `shop_digest_item_user_fkey`;

-- AlterTable
ALTER TABLE `shop_follows` ALTER COLUMN `updated_at` DROP DEFAULT;

-- AddForeignKey
ALTER TABLE `shop_follow_email_digest_items` ADD CONSTRAINT `shop_follow_email_digest_items_delivery_id_fkey` FOREIGN KEY (`delivery_id`) REFERENCES `user_email_deliveries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `shop_follow_email_digest_items` ADD CONSTRAINT `shop_follow_email_digest_items_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
