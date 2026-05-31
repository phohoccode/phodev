Tôi đang làm dự án CodeMarket với:
- Frontend: Next.js + TypeScript + Tailwind CSS + App Router
- Backend: NestJS + Prisma + MySQL
- Thanh toán hiện tại: mock payment

Hãy nâng cấp checkout từ mock payment sang thanh toán thật bằng payOS QR.

Yêu cầu quan trọng:
- Trước khi code, hãy kiểm tra tài liệu chính thức payOS hiện tại.
- Ưu tiên dùng Node SDK chính thức `@payos/node` cho backend NestJS nếu phù hợp.
- Không làm lại toàn bộ project.
- Không phá luồng order/cart/download hiện có.
- Không cho frontend tự xác nhận thanh toán thành công.
- Chỉ backend/webhook hợp lệ mới được cập nhật order thành `paid`.

Mục tiêu:
- User checkout tạo order pending.
- Backend tạo payment link/QR payOS.
- Frontend hiển thị trang thanh toán hoặc QR/link thanh toán.
- payOS gửi webhook về backend khi thanh toán thành công.
- Backend verify webhook rồi cập nhật payment/order.
- Sau khi order paid, user được tải file đã mua.

Luồng mong muốn:

1. User ở `/checkout` bấm Thanh toán.
2. Frontend gọi API backend tạo order.
3. Backend:
   - Tạo order status `pending`.
   - Tạo payment status `pending`.
   - Gọi payOS tạo payment link.
   - Lưu các thông tin cần thiết:
     - orderCode
     - checkoutUrl
     - qrCode nếu payOS trả về
     - paymentLinkId nếu có
     - expiredAt nếu có
4. Frontend nhận response và hiển thị:
   - Tổng tiền
   - Mã đơn hàng
   - Nút “Thanh toán qua payOS”
   - QR nếu có
   - Hoặc redirect/popup tới checkoutUrl
5. User thanh toán bằng QR payOS.
6. payOS gọi webhook backend.
7. Backend verify chữ ký/checksum webhook.
8. Nếu webhook hợp lệ và payment thành công:
   - Cập nhật `payments.status = success`
   - Cập nhật `orders.status = paid`
   - Set `orders.paidAt`
   - Clear cart nếu chưa clear
9. Frontend polling hoặc refresh trạng thái order.
10. Khi order paid, hiển thị nút tải sản phẩm.

Yêu cầu backend NestJS:

1. Cài package:
- `@payos/node`

2. Thêm env vào backend `.env.example`:
- PAYOS_CLIENT_ID=
- PAYOS_API_KEY=
- PAYOS_CHECKSUM_KEY=
- PAYOS_RETURN_URL=http://localhost:3000/checkout/success
- PAYOS_CANCEL_URL=http://localhost:3000/checkout/cancel
- PAYOS_WEBHOOK_URL=http://localhost:3001/payments/payos/webhook

3. Tạo hoặc cập nhật module payments:
- payments.module.ts
- payments.controller.ts
- payments.service.ts
- payos.service.ts nếu cần tách riêng
- dto/create-payos-payment.dto.ts
- dto/payos-webhook.dto.ts nếu cần

4. API cần có:
- `POST /payments/payos/create`
  - Yêu cầu user đã login.
  - Nhận orderId hoặc tạo từ cart tùy flow hiện tại.
  - Tạo payment link payOS.
  - Trả về checkoutUrl/qrCode/orderCode/paymentId.
- `POST /payments/payos/webhook`
  - Public endpoint cho payOS gọi.
  - Verify webhook data/signature/checksum theo docs payOS.
  - Idempotent: webhook gọi nhiều lần không làm sai dữ liệu.
  - Chỉ cập nhật paid một lần.
- `GET /payments/orders/:orderId/status`
  - User kiểm tra trạng thái order của chính mình.
  - Admin có thể xem nếu đã có role admin.

5. Prisma/database:
Kiểm tra schema hiện tại. Nếu thiếu thì bổ sung vào bảng payments:
- provider: `mock | payos`
- providerTransactionId nullable
- orderCode nullable unique nếu phù hợp
- checkoutUrl nullable
- qrCode nullable
- status: `pending | success | failed | cancelled`
- amount
- paidAt nullable
- rawWebhook nullable JSON nếu phù hợp

Bảng orders cần có:
- status: `pending | paid | cancelled | refunded`
- paidAt nullable
- totalAmount

6. Bảo mật:
- Không để PAYOS_API_KEY/CHECKSUM_KEY ở frontend.
- Frontend chỉ gọi backend.
- Backend mới gọi payOS.
- Webhook phải verify theo docs payOS.
- Không cho user tự gọi API “mark paid”.
- Không cập nhật order paid nếu amount không khớp.
- Không cập nhật order paid nếu orderCode không khớp.
- Không cập nhật order của user khác.

7. Idempotency:
- Nếu webhook success đã xử lý rồi thì trả success nhưng không cập nhật trùng.
- Nếu order đã paid thì không tạo payment mới, hoặc trả payment hiện tại.
- Nếu payment expired/cancelled thì xử lý trạng thái phù hợp.

Yêu cầu frontend Next.js:

1. Cập nhật `/checkout`:
- Không dùng mock payment nữa.
- Gọi API `POST /payments/payos/create`.
- Hiển thị loading khi tạo payment.
- Hiển thị lỗi nếu tạo payment thất bại.
- Hiển thị checkoutUrl hoặc QR payOS.
- Có nút “Thanh toán qua payOS”.
- Có nút “Tôi đã thanh toán, kiểm tra trạng thái” nhưng nút này chỉ gọi API status, không tự set paid.

2. Tạo/cập nhật route:
- `/checkout/success`
- `/checkout/cancel`
- Có thể nhận orderCode/orderId từ query param nếu payOS redirect về.
- Gọi API kiểm tra trạng thái order.
- Nếu paid: hiển thị thành công và link đến `/dashboard/downloads`.
- Nếu pending: hiển thị “Đang chờ xác nhận thanh toán”.
- Nếu cancelled/failed: hiển thị lỗi và cho thanh toán lại.

3. Polling trạng thái:
- Sau khi tạo payOS payment, frontend có thể poll `GET /payments/orders/:orderId/status` mỗi 3–5 giây trong tối đa 1–2 phút.
- Nếu status paid thì dừng polling và cập nhật UI.
- Không tự cập nhật paid ở frontend.

4. Cart/order:
- Sau khi order paid:
  - Cart count phải cập nhật.
  - `/dashboard/purchases` hiển thị order đã thanh toán.
  - `/dashboard/downloads` hiển thị sản phẩm có thể tải.
- Nếu payment pending thì chưa cho download.

5. UI:
- Giữ phong cách Neo-brutalism.
- Nội dung hiển thị bằng tiếng Việt.
- Không để text tràn layout.
- Có loading/empty/error state.

Yêu cầu tương thích:
- Nếu vẫn cần mock payment để dev/test, giữ mock payment sau biến env:
  - `PAYMENT_PROVIDER=mock|payos`
- Nhưng mặc định trong flow mới là payOS.
- Không xóa code mock nếu đang cần cho test, chỉ tách rõ provider.

Yêu cầu output:

## 1. Báo cáo hiện trạng payment hiện tại
- Mock payment đang nằm ở file nào.
- Checkout hiện tại đang gọi API nào.
- Order/payment schema hiện tại có gì.

## 2. Kế hoạch nâng cấp sang payOS
- Backend cần sửa gì.
- Frontend cần sửa gì.
- Database cần migration gì.
- Env cần thêm gì.

## 3. File đã sửa/tạo
Liệt kê rõ từng file.

## 4. Full code
Gửi full code các file đã sửa/tạo.

## 5. Migration/Prisma
Nếu có thay đổi schema:
- Gửi phần schema đã cập nhật.
- Ghi rõ lệnh chạy:
  - `npx prisma migrate dev --name add_payos_payment`
  - `npx prisma generate`

## 6. Hướng dẫn cấu hình payOS
Ghi rõ cần tạo các biến môi trường:
- PAYOS_CLIENT_ID
- PAYOS_API_KEY
- PAYOS_CHECKSUM_KEY
- PAYOS_RETURN_URL
- PAYOS_CANCEL_URL
- PAYOS_WEBHOOK_URL

Không hard-code secret.

## 7. Checklist test

### Local
- Login user.
- Thêm sản phẩm vào giỏ.
- Vào checkout.
- Bấm thanh toán.
- Backend tạo order pending.
- Backend tạo payment payOS.
- Frontend hiển thị QR/checkoutUrl.
- Sau khi thanh toán, webhook cập nhật order paid.
- Trang success hiển thị đúng trạng thái.
- Dashboard purchases hiển thị paid.
- Downloads cho phép tải file.
- User chưa paid không tải được file.

### Security
- Gọi trực tiếp API mark paid không tồn tại hoặc bị chặn.
- Webhook sai signature/checksum bị từ chối.
- Amount không khớp không được cập nhật paid.
- User không xem được order của người khác.
- Webhook gọi lại nhiều lần không tạo duplicate.

### Regression
- Login/logout vẫn hoạt động.
- Cart count vẫn đồng bộ.
- Header không lỗi.
- Seller/admin dashboard không bị ảnh hưởng.