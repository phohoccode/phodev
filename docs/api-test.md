# CodeMarket API Test Flow

Base URL: `http://localhost:3001/api`

## 1. Auth

### Register
`POST /auth/register`

```json
{
  "email": "newuser@example.com",
  "username": "newuser",
  "fullName": "New User",
  "password": "User@123"
}
```

Token: không cần.

### Login user
`POST /auth/login`

```json
{
  "email": "user@example.com",
  "password": "User@123"
}
```

Lưu `accessToken` và `refreshToken`.

### Me
`GET /auth/me`

Token: user/seller/admin.

## 2. Public Products

### List products
`GET /products?q=dashboard&sort=highest_rating&page=1&limit=12`

Token: không cần.

### Product detail
`GET /products/:slug`

Token: không cần.

## 3. Cart

### View cart
`GET /cart`

Token: user.

### Add to cart
`POST /cart/items`

```json
{
  "productId": "PRODUCT_ID",
  "quantity": 1
}
```

Token: user.

### Remove item
`DELETE /cart/items/:itemId`

Token: user.

## 4. Orders + Payment

### Create order from cart
`POST /orders`

```json
{}
```

Token: user.

### My orders
`GET /orders`

Token: user.

### Mock payment
`POST /payments/mock`

```json
{
  "orderId": "ORDER_ID",
  "success": true
}
```

Token: user.

## 5. Downloads

### Purchased products
`GET /downloads`

Token: user.

### Product files
`GET /downloads/products/:productId`

Token: user.

### Download file
`GET /downloads/files/:productFileId`

Token: user. Chỉ thành công nếu order đã `paid`.

## 6. Reviews

### Eligibility
`GET /products/:productId/reviews/eligibility`

Token: user.

### Create review
`POST /products/:productId/reviews`

```json
{
  "rating": 5,
  "content": "Good source code and easy setup."
}
```

Token: user đã mua sản phẩm.

### List reviews
`GET /products/:productId/reviews`

Token: không cần.

## 7. Seller

Login: `seller@example.com` / `Seller@123`

### Profile
`GET /seller/profile`

Token: seller/admin.

### Create/update profile
`PATCH /seller/profile`

```json
{
  "shopName": "CodeMarket Studio",
  "bio": "Digital product seller",
  "avatarUrl": "https://example.com/avatar.png"
}
```

Token: seller/admin.

### Products
`GET /seller/products`

Token: seller/admin.

### Create product
`POST /seller/products`

```json
{
  "categoryId": "CATEGORY_ID",
  "title": "Next.js Starter",
  "shortDescription": "Starter kit",
  "description": "Full source code",
  "price": 490000,
  "demoUrl": "https://example.com",
  "technologies": ["Next.js", "Tailwind"]
}
```

Token: seller/admin.

### Upload image
`POST /seller/products/:id/images`

Body: `multipart/form-data`, field `file`, only `jpg/jpeg/png/webp`.

Token: seller/admin owner.

### Upload source
`POST /seller/products/:id/files`

Body: `multipart/form-data`, field `file`, only `zip/rar`.

Token: seller/admin owner.

### Seller orders/revenue/reviews
- `GET /seller/orders`
- `GET /seller/revenue`
- `GET /seller/reviews`

Token: seller/admin.

## 8. Admin

Login: `admin@example.com` / `Admin@123`

### Users
- `GET /admin/users?q=user`
- `GET /admin/users/:id`
- `PATCH /admin/users/:id/status`

```json
{ "status": "blocked" }
```

- `PATCH /admin/users/:id/role`

```json
{ "role": "seller" }
```

Token: admin.

### Products
- `GET /admin/products?q=dashboard`
- `PATCH /admin/products/:id/approve`
- `PATCH /admin/products/:id/reject`

```json
{ "reason": "Missing preview file" }
```

- `PATCH /admin/products/:id/hide`
- `DELETE /admin/products/:id`

Token: admin.

### Categories
- `GET /admin/categories`
- `POST /admin/categories`

```json
{
  "name": "Mobile App",
  "description": "Mobile source code",
  "isActive": true
}
```

- `PATCH /admin/categories/:id`
- `DELETE /admin/categories/:id`

Token: admin.

### Orders/reviews/reports
- `GET /admin/orders?status=paid`
- `GET /admin/orders/:id`
- `GET /admin/reviews`
- `PATCH /admin/reviews/:id/hide`
- `DELETE /admin/reviews/:id`
- `GET /admin/reports`
- `GET /admin/audit-logs`

Token: admin.
