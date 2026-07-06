# CodeMarket / PHODEV.STORE

CodeMarket là marketplace mua bán source code, template, UI kit, plugin, script và sản phẩm số cho lập trình viên. Dự án gồm backend NestJS + Prisma + MySQL và frontend Next.js App Router + TypeScript + Tailwind CSS theo phong cách Neo Brutalism.

## Công nghệ

- Backend: NestJS, Prisma, MySQL, JWT, Cookie auth, Swagger, Helmet, Throttler, Socket.IO.
- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS.
- Realtime: Socket.IO namespace `/chat`.
- Payment: payOS QR và mock payment cho môi trường test.
- Storage: Cloudflare R2/S3-compatible object storage cho ảnh và file source.
- Email: Nodemailer, HTML template cho xác minh email, đặt lại mật khẩu và thông báo hệ thống.
- UI: Neo Brutalism, Plus Jakarta Sans, responsive desktop/mobile.

## Cấu trúc thư mục

```txt
codemarket-backend/
  prisma/
  src/auth/
  src/products/
  src/cart/
  src/orders/
  src/payments/
  src/downloads/
  src/seller/
  src/admin/
  src/reports/
  src/disputes/
  src/chat/

codemarket-frontend/
  app/
  components/
  hooks/
  lib/
  public/
  types/
  utils/
```

## Cài đặt backend

```bash
cd codemarket-backend
npm install
cp .env.example .env
```

Tạo database MySQL:

```sql
CREATE DATABASE codemarket CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Chạy Prisma và backend:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

Backend mặc định chạy tại `http://localhost:3001`.

Swagger: `http://localhost:3001/api/docs`

## Cài đặt frontend

```bash
cd codemarket-frontend
npm install
cp .env.example .env.local
npm run dev
```

Frontend mặc định chạy tại `http://localhost:3000`.

## Biến môi trường quan trọng

Backend:

```env
NODE_ENV=development
PORT=3001
DATABASE_URL="mysql://root:password@localhost:3306/codemarket"
FRONTEND_URL=http://localhost:3000
BACKEND_URL=http://localhost:3001
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
COOKIE_DOMAIN=

JWT_ACCESS_SECRET=change-me
JWT_REFRESH_SECRET=change-me

UPLOAD_DRIVER=r2
R2_ACCOUNT_ID=
R2_ENDPOINT=
R2_IMAGES_BUCKET=codemarket-images
R2_FILES_BUCKET=codemarket-files
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_PUBLIC_IMAGES_URL=

PAYOS_CLIENT_ID=
PAYOS_API_KEY=
PAYOS_CHECKSUM_KEY=
PAYOS_RETURN_URL=http://localhost:3000/checkout/success
PAYOS_CANCEL_URL=http://localhost:3000/checkout/cancel

MIN_PRODUCT_PRICE=10000
MAX_PRODUCT_PRICE=50000000
SELLER_DAILY_PAYOUT_LIMIT=500000
PLATFORM_COMMISSION_RATE=10
```

Frontend:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_APP_NAME=PHODEV.STORE
NEXT_PUBLIC_SITE_NAME=PHODEV.STORE
NEXT_PUBLIC_R2_PUBLIC_IMAGES_URL=
NEXT_PUBLIC_MIN_PRODUCT_PRICE=10000
NEXT_PUBLIC_MAX_PRODUCT_PRICE=50000000
```

Production gợi ý:

```env
FRONTEND_URL=https://phodev.xyz
BACKEND_URL=https://api.phodev.xyz
COOKIE_DOMAIN=.phodev.xyz
ALLOWED_ORIGINS=https://phodev.xyz,https://www.phodev.xyz
GOOGLE_CALLBACK_URL=https://api.phodev.xyz/auth/google/callback
NEXT_PUBLIC_API_URL=https://api.phodev.xyz/api
NEXT_PUBLIC_SITE_URL=https://phodev.xyz
```

## Script chính

Backend:

```bash
npm run start:dev
npm run build
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

Frontend:

```bash
npm run dev
npm run build
npm run start
```

## Tài khoản test

Nếu seed hiện tại chưa đổi:

- Admin: `admin@example.com` / `Admin@123`
- Seller: `seller@example.com` / `Seller@123`
- User: `user@example.com` / `User@123`

## Tính năng chính

- Auth email/password, Google OAuth, refresh token lưu hash trong database.
- Khóa tài khoản ở admin chặn cả login thường, Google login và token cũ ở protected API.
- Product catalog: tìm kiếm, lọc danh mục/công nghệ, sort, pagination.
- Seller center: tạo/sửa/xóa/ẩn/hiện/submit sản phẩm, upload ảnh preview và source file lên R2.
- Admin moderation: duyệt/từ chối/ẩn/hiện sản phẩm, quản lý user, category, review, order, payout, audit log.
- Cart/checkout/payOS: giỏ hàng backend, checkout QR, webhook success, download sau khi paid.
- Seller wallet: pending balance, available balance, held balance, withdrawn balance.
- Seller payout: chọn mức rút cố định, giới hạn rút tối thiểu và giới hạn rút mỗi ngày.
- Report/dispute marketplace: báo cáo sản phẩm, báo cáo của tôi, dispute buyer/seller/admin.
- Public seller shop: trang gian hàng public và danh sách sản phẩm đã duyệt của seller.
- Policy pages: `/terms`, `/privacy`, `/refund-policy`, `/seller-policy`.
- Email HTML template theo branding PHODEV.STORE.

## Chat realtime

Module Chat hỗ trợ buyer và seller trao đổi về từng sản phẩm.

Backend:

- `Conversation`: mỗi buyer/seller/product chỉ có một conversation.
- `Message`: text, ảnh, nhiều ảnh, read status, recall, pin.
- `ConversationReport`: report chat cho admin moderation.
- `QuickReply`: tin nhắn mẫu cho seller.
- Socket.IO namespace `/chat`, room theo `conversation:{conversationId}`.

Frontend:

- `/messages`
- `/messages/[conversationId]`
- `/seller/messages`
- `/seller/messages/[conversationId]`
- `/seller/quick-replies`
- `/admin/chat-reports`
- `/admin/chat-reports/[reportId]`

Tính năng chat:

- Gửi text và tối đa 10 ảnh/lần.
- Preview ảnh trước khi gửi, xóa từng ảnh khỏi preview.
- Realtime new message, read status, pin/unpin, recall, typing, online/offline.
- Infinite scroll tải tin nhắn cũ bằng cursor.
- Pinned messages có endpoint riêng để hiển thị đủ dù message chưa load trong timeline.
- Chặn chia sẻ thông tin liên hệ, mạng xã hội, email, số điện thoại và URL ngoài.
- Dialog cảnh báo giao dịch an toàn tự mở một lần theo conversation trong session.
- Admin chỉ xem lịch sử chat khi có report, không đọc toàn bộ chat tùy ý.

API chat chính:

- `POST /api/chat/conversations`
- `GET /api/chat/conversations`
- `GET /api/chat/conversations/:conversationId`
- `GET /api/chat/conversations/:conversationId/pinned`
- `GET /api/chat/unread-count`
- `POST /api/chat/messages`
- `PATCH /api/chat/messages/read`
- `PATCH /api/chat/messages/:messageId/revoke`
- `PATCH /api/chat/messages/:messageId/pin`
- `PATCH /api/chat/messages/:messageId/unpin`
- `POST /api/chat/report`
- `GET /api/chat/quick-replies`
- `POST /api/chat/quick-replies`
- `PATCH /api/chat/quick-replies/:id`
- `DELETE /api/chat/quick-replies/:id`
- `PATCH /api/chat/quick-replies/reorder`

Admin chat moderation:

- `GET /api/admin/chat-reports`
- `GET /api/admin/chat-reports/:id`
- `PATCH /api/admin/chat-reports/:id/status`
- `PATCH /api/admin/chat/conversations/:id/lock`
- `PATCH /api/admin/chat/conversations/:id/unlock`

## API chính

- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh`, `/api/auth/me`
- Products: `/api/products`, `/api/products/:slug`, `/api/products/:id/reviews`
- Cart: `/api/cart`, `/api/cart/items`
- Orders: `/api/orders`
- Payments: `/api/payments/mock`, `/api/payments/payos/create`, `/api/payments/payos/webhook`
- Downloads: `/api/downloads`, `/api/downloads/files/:productFileId`
- Seller: `/api/seller/profile`, `/api/seller/products`, `/api/seller/orders`, `/api/seller/revenue`
- Seller wallet/payout: `/api/seller/wallet`, `/api/seller/payouts`, `/api/seller/payouts/limits`, `/api/seller/payout-method`
- Admin: `/api/admin/users`, `/api/admin/products`, `/api/admin/categories`, `/api/admin/orders`, `/api/admin/reviews`
- Admin payout/revenue: `/api/admin/payouts`, `/api/admin/seller-transactions/pending`, `/api/admin/seller-transactions/:id/release`
- Audit logs: `/api/admin/audit-logs`
- Reports: `/api/products/:productId/reports`, `/api/reports/my`, `/api/reports/admin`
- Disputes: `/api/disputes`, `/api/me/disputes`, `/api/seller/disputes`, `/api/admin/disputes`

## Luồng mua hàng

1. Buyer đăng nhập.
2. Buyer thêm sản phẩm vào giỏ hàng.
3. Buyer tạo order và QR payOS.
4. payOS webhook xác nhận payment success.
5. Backend cập nhật order `paid`.
6. Backend tạo seller transaction trạng thái pending.
7. Buyer tải source file qua backend download API.
8. Admin release seller transaction để chuyển tiền từ pending sang available.
9. Seller tạo payout từ available balance.
10. Admin xử lý payout thủ công.

## Luồng seller wallet và payout

- Tiền sale vào `pendingBalance` sau khi payment success.
- Admin duyệt giao dịch chờ để chuyển sang `availableBalance`.
- Nếu transaction liên quan dispute đang mở, admin không release cho đến khi dispute xử lý xong.
- Seller chỉ rút từ `availableBalance`.
- Seller payout chỉ cho các mức cố định: `50.000đ`, `100.000đ`, `200.000đ`, `500.000đ`.
- Seller phải có thông tin ngân hàng hợp lệ trước khi rút.
- Hệ thống giới hạn tổng số tiền rút theo ngày bằng `SELLER_DAILY_PAYOUT_LIMIT`.

## Route frontend cần kiểm tra

Public:

- `/`
- `/products`
- `/products/[slug]`
- `/sellers/[slug]`
- `/terms`
- `/privacy`
- `/refund-policy`
- `/seller-policy`

Buyer:

- `/cart`
- `/checkout`
- `/dashboard`
- `/dashboard/purchases`
- `/dashboard/downloads`
- `/dashboard/reports`
- `/dashboard/disputes`
- `/messages`

Seller:

- `/seller`
- `/seller/products`
- `/seller/products/create`
- `/seller/orders`
- `/seller/revenue`
- `/seller/profile`
- `/seller/wallet`
- `/seller/payouts`
- `/seller/payout-method`
- `/seller/messages`
- `/seller/quick-replies`

Admin:

- `/admin`
- `/admin/users`
- `/admin/products`
- `/admin/categories`
- `/admin/orders`
- `/admin/reviews`
- `/admin/reports`
- `/admin/chat-reports`
- `/admin/audit-logs`
- `/admin/payouts`
- `/admin/seller-transactions`

## Bảo mật

- Password dùng bcrypt hash.
- Refresh token lưu dạng hash, không lưu raw token.
- Auth dùng httpOnly cookie `access_token` và `refresh_token`.
- CORS dùng allowlist từ env, không dùng wildcard trong production.
- Cookie domain tách local/production, production dùng `.phodev.xyz`.
- Helmet bật trong backend.
- DTO validate bằng `ValidationPipe`.
- API protected luôn kiểm tra user mới nhất từ database để chặn tài khoản bị khóa.
- File source không public trực tiếp; download luôn đi qua backend để kiểm tra quyền mua hàng.
- R2 private source file chỉ trả signed URL ngắn hạn hoặc stream qua backend theo quyền.
- Seller/admin API bảo vệ bằng JWT guard và role guard.
- Chat kiểm tra quyền participant theo conversation.
- Chat chặn thông tin liên hệ và link ngoài ở backend trước khi lưu message.
- Audit log ghi các hành động admin quan trọng.

## Storage R2

- Ảnh sản phẩm, ảnh seller avatar và ảnh chat dùng bucket `codemarket-images`.
- File source `.zip/.rar` dùng bucket `codemarket-files`.
- Backend chỉ lưu metadata file vào database.
- Source file không được expose permanent URL ra frontend.
- Frontend hiển thị ảnh public bằng URL từ backend/R2 public domain.

## SEO và monitoring

- Frontend dùng `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_DEFAULT_OG_IMAGE`.
- Sitemap public: `/sitemap.xml`.
- Robots public: `/robots.txt`.
- Route riêng tư như `/dashboard`, `/seller`, `/admin`, `/cart`, `/checkout`, `/login`, `/register` nên `noindex`.
- Backend có request log với requestId, method, URL, status, response time, userId và role nếu có.
- Error log không ghi body/header nhạy cảm.
- Health endpoints dưới global prefix API:
  - `/api/health`
  - `/api/health/live`
  - `/api/health/ready`

## Ghi chú phát triển

- Không commit `.env`, `.env.local` hoặc secret thật.
- Sau khi thay Prisma schema, chạy:

```bash
cd codemarket-backend
npm run prisma:generate
npm run prisma:migrate
```

- Trước khi tạo PR hoặc deploy, chạy:

```bash
cd codemarket-backend
npm run build

cd ../codemarket-frontend
npm run build
```
