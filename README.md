# CodeMarket

Marketplace bán source code, template, plugin, script và sản phẩm số. Dự án gồm backend NestJS + Prisma + MySQL và frontend Next.js App Router + TypeScript + Tailwind CSS.

## Công nghệ

- Backend: NestJS, Prisma, MySQL, JWT, bcrypt, Swagger, Helmet, Throttler.
- Frontend: Next.js, TypeScript, Tailwind CSS, App Router.
- Auth: access token ngắn hạn, refresh token hash trong database.
- Upload: ảnh preview và file source code được xử lý qua backend.

## Cấu trúc

```txt
codemarket-backend/
  prisma/
  src/auth
  src/products
  src/reviews
  src/cart
  src/orders
  src/payments
  src/downloads
  src/seller
  src/admin
codemarket-frontend/
  app/
  components/
  lib/
  types/
docs/
```

## Cài backend

```bash
cd codemarket-backend
npm install
cp .env.example .env
```

Tạo database MySQL:

```sql
CREATE DATABASE codemarket CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Chạy Prisma:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

Swagger: `http://localhost:3001/api/docs`

## Cài frontend

```bash
cd codemarket-frontend
npm install
cp .env.example .env.local
npm run dev
```

Frontend: `http://localhost:3000`

## Tài khoản test

- Admin: `admin@example.com` / `Admin@123`
- Seller: `seller@example.com` / `Seller@123`
- User: `user@example.com` / `User@123`

## API chính

- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh`, `/api/auth/me`
- Products: `/api/products`, `/api/products/:slug`, `/api/products/:id/reviews`
- Cart: `/api/cart`
- Orders: `/api/orders`
- Payments: `/api/payments/mock`
- Downloads: `/api/downloads`, `/api/downloads/files/:productFileId`
- Seller: `/api/seller/profile`, `/api/seller/products`, `/api/seller/orders`, `/api/seller/revenue`
- Admin: `/api/admin/users`, `/api/admin/products`, `/api/admin/categories`, `/api/admin/orders`, `/api/admin/reviews`, `/api/admin/reports`

## Luồng test mua hàng

1. Login user hoặc register tài khoản mới.
2. Gọi `GET /api/products`, lấy `productId`.
3. Add to cart: `POST /api/cart/items`.
4. Tạo order: `POST /api/orders`.
5. Thanh toán giả lập: `POST /api/payments/mock`.
6. Xem file được mua: `GET /api/downloads`.
7. Download qua backend: `GET /api/downloads/files/:productFileId`.

## Route bảo vệ frontend

- `/dashboard`, `/dashboard/purchases`, `/dashboard/downloads`: cần đăng nhập.
- `/seller/*`: cần role `seller` hoặc `admin`.
- `/admin/*`: cần role `admin`.
- Khi chưa đăng nhập, UI redirect về `/login?next=<current-path>`.

## API integration

- Frontend gọi backend qua `NEXT_PUBLIC_API_URL`.
- API client chính nằm ở `codemarket-frontend/lib/api.ts`.
- Service layer chuẩn nằm ở `codemarket-frontend/lib/services/*`.
- TypeScript types dùng chung ở `codemarket-frontend/types/*` và re-export tại `codemarket-frontend/lib/types`.
- Mock data cũ đã được đưa vào `codemarket-frontend/lib/mock/` và không còn được import trong route/page chính.
- Product search/filter/sort/pagination dùng `/api/products`.
- Auth dùng httpOnly cookies `access_token` và `refresh_token`; frontend gọi API với `credentials: include`.
- Header lấy trạng thái đăng nhập từ `AuthProvider` qua `/api/auth/me`, không đọc localStorage.

## Checklist kiểm tra UI

- Public: `/`, `/products`, `/products/[slug]`, `/login`, `/register`.
- Buyer: `/cart`, `/checkout`, `/dashboard`, `/dashboard/purchases`, `/dashboard/downloads`.
- Seller: `/seller`, `/seller/products`, `/seller/products/create`, `/seller/orders`, `/seller/revenue`, `/seller/profile`.
- Admin: `/admin`, `/admin/users`, `/admin/products`, `/admin/categories`, `/admin/orders`, `/admin/reviews`, `/admin/reports`.

## Lưu ý bảo mật

- Password dùng bcrypt hash.
- Refresh token lưu dạng hash, không lưu raw token.
- Login bị rate limit.
- CORS cấu hình bằng `CORS_ORIGIN`.
- Helmet bật trong `main.ts`.
- DTO được validate global bằng `ValidationPipe`.
- Source file không public trực tiếp, download luôn kiểm tra paid order.
- Seller/admin API được bảo vệ bằng JWT + Role Guard.
- Seller product kiểm tra owner trong service trước khi update/delete/upload.
- Dữ liệu quan trọng dùng soft delete.
- Response lỗi thống nhất qua exception filter.

Chi tiết test API: xem [docs/api-test.md](docs/api-test.md).
