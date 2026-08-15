-- Cart items represent unique digital products. The existing
-- cart_id/product_id unique key already guarantees one row per product.
ALTER TABLE `cart_items` DROP COLUMN `quantity`;
