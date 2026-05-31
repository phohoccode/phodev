# Bộ Prompt Phát Triển Dự Án CodeMarket

## 1. Mô tả tổng quan dự án

Tên dự án: **CodeMarket**

Mục tiêu: xây dựng một website marketplace bán sản phẩm số/code, gồm source code website, template frontend, project Next.js, script backend, web truyện, web xem phim mẫu, dashboard admin, plugin, tài liệu lập trình và các sản phẩm số liên quan.

Công nghệ bắt buộc:

- Frontend: **Next.js + TypeScript + Tailwind CSS + App Router**
- Backend: **NestJS + TypeScript + REST API**
- Database: **MySQL**
- ORM: **Prisma**
- Authentication: **JWT + Refresh Token**
- Phân quyền: **user, seller, admin**
- Upload: ảnh preview sản phẩm và file source code dạng `.zip`, `.rar`
- API Docs: **Swagger**
- Giao diện: hiện đại, cá tính, sạch, theo hướng **Neo-brutalism UI** nhưng vẫn dễ dùng và responsive.

---

## 2. Prompt tổng dùng để khởi tạo ý tưởng dự án

```text
Tôi cần xây dựng một website marketplace tên là CodeMarket dùng để đăng bán các sản phẩm số liên quan đến code, ví dụ: source code website, template frontend, project Next.js, script backend, theme UI, plugin, tài liệu lập trình, web truyện mẫu, web xem phim mẫu, landing page, dashboard admin và các sản phẩm số khác.

Yêu cầu tổng thể:
- Giao diện hiện đại, cá tính, sạch sẽ, theo hướng Neo-brutalism UI.
- Dùng nền sáng, tương phản cao, border đậm, shadow lệch khối, typography rõ ràng, không làm giao diện rối mắt.
- Website phải responsive tốt trên desktop, tablet và mobile.
- Kiến trúc tách riêng frontend và backend.

Công nghệ bắt buộc:
- Frontend: Next.js, TypeScript, Tailwind CSS, App Router.
- Backend: NestJS, TypeScript, REST API.
- Database: MySQL.
- ORM: Prisma.
- Authentication: JWT + refresh token.
- Upload file: hỗ trợ upload ảnh sản phẩm và file source code dạng .zip/.rar.
- Phân quyền: user, seller, admin.

Yêu cầu triển khai theo kiểu MVP trước, không làm quá phức tạp ở phiên bản đầu.
Ưu tiên hoàn thành các chức năng cốt lõi:
- Đăng ký, đăng nhập, đăng xuất.
- Refresh token.
- Phân quyền user/seller/admin.
- CRUD sản phẩm.
- Upload ảnh sản phẩm.
- Upload file source code.
- Giỏ hàng.
- Tạo đơn hàng.
- Thanh toán giả lập.
- Sau khi đơn hàng paid thì user được tải file.
- Admin duyệt sản phẩm.
- Seller quản lý sản phẩm của mình.
- User xem lịch sử mua hàng và tải lại sản phẩm đã mua.

Thanh toán:
- Giai đoạn đầu chỉ cần thanh toán giả lập.
- Chưa cần tích hợp VNPay, Momo, PayPal.
- Có thể thêm cột payment_method và payment_status để sau này mở rộng.

Upload file:
- Lưu file local trong backend trước.
- Ảnh sản phẩm lưu trong thư mục uploads/images.
- File source code lưu trong thư mục uploads/files.
- Chỉ cho phép file .zip, .rar.
- Không public trực tiếp file source code.
- Tải file phải đi qua API backend để kiểm tra quyền mua hàng.

Backend NestJS:
- Chia module rõ ràng.
- Có DTO validation bằng class-validator.
- Có JWT Guard.
- Có Role Guard.
- Có exception handling rõ ràng.
- Có pagination, search, filter, sort.
- Có Swagger API docs.
- Có seed dữ liệu mẫu.

Frontend Next.js:
- Dùng App Router.
- Dùng TypeScript.
- Dùng Tailwind CSS.
- Có layout riêng cho public, auth, user dashboard, seller dashboard, admin dashboard.
- Component tái sử dụng rõ ràng.
- Có loading state, empty state, error state.
- Có form validation.
- Responsive đầy đủ.

Quy trình thực hiện:
Không viết toàn bộ dự án trong một lần nếu quá dài.
Hãy chia thành từng giai đoạn:
Giai đoạn 0: Khởi tạo project từ thư mục trống hoặc thư mục Next.js/NestJS chưa đầy đủ file.
Giai đoạn 1: Cấu trúc dự án, database schema, Prisma schema, API endpoints.
Giai đoạn 2: Backend auth, users, roles.
Giai đoạn 3: Backend products, categories, uploads.
Giai đoạn 4: Frontend public site, trang chủ, danh sách sản phẩm, chi tiết sản phẩm.
Giai đoạn 5: Cart, order, checkout, download sau khi mua.
Giai đoạn 6: Seller dashboard.
Giai đoạn 7: Admin dashboard.
Giai đoạn 8: Review, search, filter, sort, pagination nâng cao.
Giai đoạn 9: Security, seed data, README, test API.
Giai đoạn 10: Hoàn thiện UI/UX và kiểm tra toàn dự án MVP.
Giai đoạn 11: Deployment, Docker, production config.
Giai đoạn 12: Testing nâng cao và CI/CD.
Giai đoạn 13: SEO, performance, logging, monitoring.
Giai đoạn 14: Cloud storage, email notification, password reset thật.
Giai đoạn 15: Marketplace nâng cao: chính sách, report, dispute, seller payout.

Nếu thư mục project chưa đầy đủ file, hãy bắt đầu từ Giai đoạn 0. Nếu project đã có nền tảng, hãy bắt đầu từ Giai đoạn 1.
```

---

# 3. Prompt theo từng giai đoạn

---

## Giai đoạn 0: Khởi tạo project từ thư mục trống hoặc thiếu file

### Mục tiêu

Tạo nền tảng ban đầu cho dự án nếu frontend/backend chưa có đủ file cần thiết:

- Khởi tạo frontend Next.js.
- Khởi tạo backend NestJS.
- Cấu hình TypeScript, Tailwind CSS, Prisma, env.
- Tạo cấu trúc thư mục chuẩn để các giai đoạn sau có thể triển khai tiếp.
- Đảm bảo project có thể chạy được ở môi trường local.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hiện tại thư mục project chưa có đầy đủ các file cần thiết. Hãy thực hiện Giai đoạn 0: Khởi tạo project từ thư mục trống hoặc thiếu file.

Yêu cầu chung:
1. Kiểm tra cấu trúc thư mục hiện tại.
2. Nếu thiếu frontend thì tạo project Next.js + TypeScript + Tailwind CSS + App Router.
3. Nếu thiếu backend thì tạo project NestJS + TypeScript.
4. Nếu thiếu file cấu hình thì tạo bổ sung.
5. Không chỉ hướng dẫn, hãy tạo trực tiếp các file cần thiết.
6. Không viết toàn bộ chức năng nghiệp vụ ở giai đoạn này, chỉ tạo nền tảng chạy được.

Frontend cần có tối thiểu:
- app/layout.tsx
- app/page.tsx
- app/globals.css
- components/
- lib/
- types/
- hooks/
- middleware.ts nếu cần auth redirect sau này
- .env.example
- next.config.ts
- tailwind.config.ts
- tsconfig.json
- package.json

Backend cần có tối thiểu:
- src/main.ts
- src/app.module.ts
- src/prisma/prisma.module.ts
- src/prisma/prisma.service.ts
- src/config/
- src/common/
- prisma/schema.prisma
- prisma/seed.ts nếu cần chuẩn bị trước
- .env.example
- package.json
- tsconfig.json

Yêu cầu cấu hình:
- Frontend dùng biến môi trường NEXT_PUBLIC_API_URL.
- Backend dùng DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET, CORS_ORIGIN.
- Prisma kết nối MySQL.
- Tailwind CSS hoạt động trong Next.js.
- Backend bật validation pipe cơ bản.
- Backend chuẩn bị Swagger nhưng chưa cần mô tả đầy đủ API.

Yêu cầu UI ban đầu:
- Tạo trang home tạm thời cho CodeMarket.
- Dùng phong cách Neo-brutalism UI.
- Có border đậm, shadow lệch khối, typography rõ ràng.
- Responsive cơ bản.

Yêu cầu output:
- Tạo đầy đủ file/thư mục cần thiết.
- Liệt kê file đã tạo hoặc đã sửa.
- Ghi rõ lệnh cài dependency.
- Ghi rõ lệnh chạy frontend/backend.
- Đảm bảo có thể chạy local bằng npm run dev.
```

### Checklist hoàn thành

- [ ] Frontend Next.js chạy được.
- [ ] Backend NestJS chạy được.
- [ ] Tailwind CSS hoạt động.
- [ ] Prisma được cấu hình.
- [ ] Có `.env.example` cho frontend/backend.
- [ ] Có cấu trúc thư mục chuẩn.
- [ ] Có trang home tạm thời.
- [ ] Có lệnh chạy local rõ ràng.

---

## Giai đoạn 1: Thiết kế cấu trúc dự án, database và Prisma schema

### Mục tiêu

Tạo nền móng cho toàn bộ dự án:

- Cấu trúc thư mục frontend.
- Cấu trúc thư mục backend.
- Thiết kế database MySQL.
- Viết Prisma schema.
- Liệt kê API endpoints chính.
- Xác định luồng dữ liệu giữa frontend và backend.

### Prompt sử dụng

```text
Dựa trên dự án CodeMarket, hãy thực hiện Giai đoạn 1.

Yêu cầu:
1. Đề xuất cấu trúc thư mục frontend Next.js.
2. Đề xuất cấu trúc thư mục backend NestJS.
3. Thiết kế database MySQL đầy đủ cho marketplace bán source code/sản phẩm số.
4. Viết Prisma schema hoàn chỉnh.
5. Liệt kê API endpoints chính cho các module:
   - auth
   - users
   - roles
   - categories
   - products
   - product images
   - product files
   - cart
   - orders
   - payments
   - downloads
   - reviews
   - seller
   - admin
6. Giải thích ngắn gọn quan hệ giữa các bảng.
7. Chưa cần viết code backend/frontend ở giai đoạn này.

Các bảng cần có tối thiểu:
- users
- roles
- seller_profiles
- categories
- products
- product_images
- product_files
- carts
- cart_items
- orders
- order_items
- payments
- reviews
- coupons
- downloads
- audit_logs
- refresh_tokens

Yêu cầu thiết kế:
- Có created_at, updated_at.
- Có soft delete nếu phù hợp.
- Product có trạng thái: draft, pending, approved, rejected, hidden.
- Order có trạng thái: pending, paid, cancelled, refunded.
- Payment có trạng thái: pending, success, failed.
- Download phải kiểm tra người dùng đã mua sản phẩm.
- File source code không được public trực tiếp.

Hãy trình bày rõ ràng theo từng phần.
```

### Checklist hoàn thành

- [ ] Có cấu trúc frontend.
- [ ] Có cấu trúc backend.
- [ ] Có đầy đủ bảng database.
- [ ] Có Prisma schema.
- [ ] Có API endpoints.
- [ ] Quan hệ database hợp lý.
- [ ] Có trạng thái sản phẩm, đơn hàng, thanh toán.
- [ ] Có logic bảo vệ file tải về.

---

## Giai đoạn 2: Backend Auth, Users, Roles

### Mục tiêu

Xây dựng hệ thống tài khoản và phân quyền.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 2: Backend Auth, Users, Roles bằng NestJS + Prisma + MySQL.

Yêu cầu backend:
1. Tạo các module:
   - auth
   - users
   - roles
2. Viết đầy đủ file theo cấu trúc NestJS:
   - module
   - controller
   - service
   - dto
   - guard
   - strategy
   - decorator
3. Chức năng auth:
   - Đăng ký tài khoản.
   - Đăng nhập.
   - Đăng xuất.
   - Refresh token.
   - Lấy thông tin user hiện tại.
   - Đổi mật khẩu.
   - Quên mật khẩu ở mức cơ bản, có thể tạo token reset nhưng chưa cần gửi email thật.
4. Bảo mật:
   - Hash password bằng bcrypt.
   - Không trả password trong response.
   - JWT access token thời gian ngắn.
   - Refresh token lưu database hoặc hash refresh token.
   - JWT Guard.
   - Roles Guard.
   - Decorator @CurrentUser.
   - Decorator @Roles.
5. Role mặc định:
   - user
   - seller
   - admin
6. DTO validation:
   - class-validator
   - class-transformer
7. Swagger:
   - Thêm ApiTags.
   - Thêm mô tả request/response cơ bản.
```

### Checklist hoàn thành

- [ ] Đăng ký được user.
- [ ] Đăng nhập trả access token và refresh token.
- [ ] Refresh token hoạt động.
- [ ] Password được hash.
- [ ] API `/auth/me` hoạt động.
- [ ] Role Guard hoạt động.
- [ ] Không trả password.
- [ ] Swagger hiển thị endpoint auth.
- [ ] Có seed role user/seller/admin.

---

## Giai đoạn 3: Backend Products, Categories, Uploads

### Mục tiêu

Xây dựng module sản phẩm, danh mục và upload file.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 3: Backend Products, Categories, Uploads bằng NestJS + Prisma.

Yêu cầu module:
1. Tạo module categories:
   - Tạo danh mục.
   - Cập nhật danh mục.
   - Xóa mềm danh mục.
   - Danh sách danh mục.
   - Chi tiết danh mục theo slug.
2. Tạo module products:
   - Seller tạo sản phẩm.
   - Seller cập nhật sản phẩm của mình.
   - Seller ẩn/hiện sản phẩm.
   - Seller xóa mềm sản phẩm.
   - User xem danh sách sản phẩm đã được approved.
   - User xem chi tiết sản phẩm theo slug.
   - Admin duyệt sản phẩm.
   - Admin từ chối sản phẩm.
3. Tạo module uploads:
   - Upload ảnh preview sản phẩm.
   - Upload file source code .zip/.rar.
   - Validate file type.
   - Validate dung lượng file.
   - Lưu ảnh vào uploads/images.
   - Lưu file source code vào uploads/files.
   - Không public trực tiếp file source code.
4. Search/filter/sort/pagination:
   - Search theo keyword.
   - Filter theo category.
   - Filter theo technology.
   - Filter theo price min/max.
   - Sort theo latest, price_asc, price_desc, best_selling, highest_rating.
   - Pagination page/limit.
5. Bảo mật:
   - Chỉ seller hoặc admin được tạo/cập nhật sản phẩm.
   - Seller chỉ sửa sản phẩm của chính mình.
   - User thường không được upload sản phẩm.
   - Product file chỉ được lưu metadata, chưa cho download công khai.
6. Swagger đầy đủ cho products/categories/uploads.
```

### Checklist hoàn thành

- [ ] Tạo danh mục.
- [ ] Tạo sản phẩm.
- [ ] Upload ảnh.
- [ ] Upload file source code.
- [ ] Seller chỉ sửa sản phẩm của mình.
- [ ] Admin duyệt/từ chối sản phẩm.
- [ ] User chỉ thấy sản phẩm approved.
- [ ] Search/filter/sort/pagination hoạt động.

---

## Giai đoạn 4: Frontend Public Site

### Mục tiêu

Xây dựng giao diện khách truy cập:

- Trang chủ.
- Danh sách sản phẩm.
- Chi tiết sản phẩm.
- Đăng nhập.
- Đăng ký.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 4: Frontend Public Site bằng Next.js + TypeScript + Tailwind CSS + App Router.

Mục tiêu là xây dựng giao diện khách truy cập cho nền tảng bán source code, template, plugin và sản phẩm số.

Yêu cầu phong cách giao diện:

* Thiết kế theo hướng Neo-brutalism UI (giao diện tân thô mộc).
* Giao diện hiện đại, cá tính, nổi bật, không quá mềm mại như Material Design.
* Sử dụng bố cục rõ ràng, hình khối mạnh, đường viền dày.
* Ưu tiên màu nền sáng, màu nhấn mạnh, tương phản cao.
* Dùng border (đường viền) đậm, ví dụ: `border-2`, `border-black`.
* Dùng shadow (đổ bóng) kiểu lệch khối, ví dụ: `shadow-[4px_4px_0_#000]`.
* Button (nút bấm), card (thẻ nội dung), input (ô nhập liệu) cần có cảm giác “blocky” rõ ràng.
* Bo góc vừa phải hoặc ít bo góc, tránh quá mềm.
* Không dùng glassmorphism (hiệu ứng kính mờ).
* Không dùng gradient (chuyển màu) quá nhiều.
* Typography (kiểu chữ) cần mạnh, dễ đọc, có phân cấp rõ.
* Giao diện vẫn phải sạch, dễ dùng, không rối mắt.
* Responsive (tương thích desktop/tablet/mobile) tốt.
* Có hover state (trạng thái khi rê chuột), active state (trạng thái khi nhấn), focus state (trạng thái khi nhập/chọn) rõ ràng.
* Có thể hỗ trợ dark mode (chế độ tối) nếu không làm quá phức tạp.

Các trang cần tạo:

1. `/`

* Header.
* Search bar lớn.
* Hero section nổi bật theo phong cách Neo-brutalism.
* Danh mục nổi bật.
* Sản phẩm mới nhất.
* Sản phẩm bán chạy.
* Sản phẩm đánh giá cao.
* Footer.

2. `/products`

* Danh sách sản phẩm dạng grid.
* Search.
* Filter sidebar.
* Sort dropdown.
* Pagination.
* Loading skeleton.
* Empty state.
* Error state.

3. `/products/[slug]`

* Ảnh preview sản phẩm.
* Tên sản phẩm.
* Giá.
* Mô tả.
* Công nghệ sử dụng.
* Demo link.
* Thông tin seller.
* Rating/reviews.
* Nút thêm vào giỏ hàng.
* Nút mua ngay.
* Bố cục chi tiết sản phẩm rõ ràng, có card viền đậm và shadow lệch khối.

4. `/login`

* Form đăng nhập.
* Validate dữ liệu.
* Gọi API backend.
* Lưu access token phù hợp.
* Hiển thị loading/error state.
* Thiết kế form theo phong cách Neo-brutalism với input viền đậm, button nổi bật.

5. `/register`

* Form đăng ký.
* Validate dữ liệu.
* Gọi API backend.
* Hiển thị loading/error state.
* Thiết kế đồng bộ với trang login.

Component cần có:

* Header
* Footer
* SearchBar
* ProductCard
* ProductGrid
* FilterSidebar
* CategoryTabs
* RatingStars
* PriceTag
* LoadingSkeleton
* EmptyState
* ErrorState
* Button
* Input
* Modal hoặc Dialog nếu cần
* Toast notification

Yêu cầu kỹ thuật:

* Tách API client riêng.
* Có file cấu hình env.
* Dùng TypeScript interface/type cho Product, Category, User.
* Không hard-code URL API trong component.
* Có loading state, error state, empty state.
* Code rõ ràng, dễ bảo trì.
* Tách component hợp lý.
* Ưu tiên tái sử dụng component.
* Dùng Tailwind CSS utility class phù hợp.
* Các class giao diện Neo-brutalism nên được tái sử dụng để tránh lặp code quá nhiều.

Gợi ý style Neo-brutalism:

* Card sản phẩm có thể dùng:

  * `border-2 border-black`
  * `shadow-[4px_4px_0_#000]`
  * `hover:translate-x-[-2px] hover:translate-y-[-2px]`
  * `hover:shadow-[6px_6px_0_#000]`
* Button chính có thể dùng:

  * nền màu nổi bật
  * chữ đậm
  * viền đen dày
  * shadow lệch khối
* Input có thể dùng:

  * viền đen rõ
  * focus ring rõ ràng
  * nền trắng hoặc màu pastel nhẹ
* Màu sắc gợi ý:

  * trắng / đen làm nền chính
  * vàng, xanh dương, hồng, xanh lá làm màu nhấn
  * tránh phối quá nhiều màu trên cùng một khu vực

Kết quả mong muốn:

* Trang chủ hiển thị đẹp, nổi bật, đúng tinh thần Neo-brutalism.
* Trang sản phẩm có filter/sort/search đầy đủ.
* Trang chi tiết sản phẩm đầy đủ thông tin.
* Login hoạt động.
* Register hoạt động.
* Có API client riêng.
* Có loading/empty/error state.
* Responsive tốt.
* UI đồng nhất, cá tính, phù hợp với marketplace bán sản phẩm số.
```

### Checklist hoàn thành

- [ ] Trang chủ hiển thị đẹp.
- [ ] Trang sản phẩm có filter/sort/search.
- [ ] Trang chi tiết sản phẩm đầy đủ.
- [ ] Login hoạt động.
- [ ] Register hoạt động.
- [ ] Có API client riêng.
- [ ] Có loading/empty/error state.
- [ ] Responsive tốt.

---

## Giai đoạn 5: Cart, Orders, Checkout, Download

### Mục tiêu

Hoàn thiện luồng mua hàng.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 5: Cart, Orders, Checkout, Download.

Yêu cầu backend:
1. Module cart:
   - Thêm sản phẩm vào giỏ hàng.
   - Xóa sản phẩm khỏi giỏ hàng.
   - Xem giỏ hàng hiện tại.
   - Cập nhật giỏ hàng nếu cần.
2. Module orders:
   - Tạo đơn hàng từ giỏ hàng.
   - Xem lịch sử đơn hàng của user.
   - Xem chi tiết đơn hàng.
   - Admin xem tất cả đơn hàng.
3. Module payments:
   - Thanh toán giả lập.
   - Cập nhật order status thành paid khi thanh toán thành công.
   - Lưu payment record.
   - payment_method: mock.
   - payment_status: pending/success/failed.
4. Module downloads:
   - User chỉ tải được file khi đã mua sản phẩm và đơn hàng paid.
   - API download phải kiểm tra quyền.
   - Không public trực tiếp file source code.
   - Ghi log lượt tải vào bảng downloads.
5. Bảo mật:
   - User chỉ xem đơn hàng của mình.
   - Admin xem được tất cả.
   - Seller xem được đơn hàng chứa sản phẩm của mình.
   - File tải về phải đi qua backend API.

Yêu cầu frontend:
1. `/cart`
   - Hiển thị sản phẩm trong giỏ.
   - Xóa sản phẩm.
   - Tổng tiền.
   - Nút checkout.
2. `/checkout`
   - Hiển thị tóm tắt đơn hàng.
   - Chọn phương thức thanh toán giả lập.
   - Nút xác nhận thanh toán.
3. `/dashboard/purchases`
   - Lịch sử mua hàng.
4. `/dashboard/downloads`
   - Danh sách sản phẩm đã mua.
   - Nút tải file.
5. Cập nhật nút:
   - Add to cart.
   - Buy now.
```

### Checklist hoàn thành

- [ ] Thêm giỏ hàng.
- [ ] Xóa khỏi giỏ.
- [ ] Tạo order.
- [ ] Thanh toán giả lập.
- [ ] Order chuyển sang paid.
- [ ] User tải được file đã mua.
- [ ] User không mua thì không tải được.
- [ ] Có lịch sử mua hàng.

---

## Giai đoạn 6: Seller Dashboard

### Mục tiêu

Xây dựng khu vực người bán.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 6: Seller Dashboard.

Yêu cầu backend:
1. Seller profile:
   - Tạo/cập nhật hồ sơ người bán.
   - Thông tin shop name, bio, avatar, status.
2. Seller products:
   - Xem danh sách sản phẩm của seller.
   - Tạo sản phẩm.
   - Cập nhật sản phẩm.
   - Upload ảnh.
   - Upload file source code.
   - Ẩn/hiện sản phẩm.
   - Xóa mềm sản phẩm.
3. Seller orders:
   - Xem đơn hàng chứa sản phẩm của seller.
   - Xem chi tiết đơn hàng.
4. Seller revenue:
   - Tổng doanh thu.
   - Doanh thu theo tháng.
   - Sản phẩm bán chạy.
   - Số lượt bán.
5. Guard:
   - Chỉ role seller/admin được vào API seller.
   - Seller chỉ thấy dữ liệu của chính mình.

Yêu cầu frontend:
Tạo layout seller dashboard và các trang:
- `/seller`
- `/seller/products`
- `/seller/products/create`
- `/seller/products/[id]/edit`
- `/seller/orders`
- `/seller/revenue`
- `/seller/profile`

Giao diện:
- Sidebar dashboard.
- Header.
- Card thống kê.
- Bảng sản phẩm.
- Form tạo/cập nhật sản phẩm.
- Upload ảnh preview.
- Upload file source code.
- Trạng thái sản phẩm: draft, pending, approved, rejected, hidden.
- Bảng đơn hàng.
- Biểu đồ doanh thu đơn giản nếu có thể.
```

### Checklist hoàn thành

- [ ] Seller có dashboard.
- [ ] Seller tạo sản phẩm.
- [ ] Seller upload ảnh/file.
- [ ] Seller sửa sản phẩm của mình.
- [ ] Seller xem đơn hàng.
- [ ] Seller xem doanh thu.
- [ ] Seller không xem được dữ liệu seller khác.

---

## Giai đoạn 7: Admin Dashboard

### Mục tiêu

Xây dựng khu vực quản trị hệ thống.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 7: Admin Dashboard.

Yêu cầu backend:
1. Admin users:
   - Danh sách user.
   - Tìm kiếm user.
   - Khóa/mở khóa user.
   - Cập nhật role user.
   - Xem chi tiết user.
2. Admin products:
   - Danh sách tất cả sản phẩm.
   - Duyệt sản phẩm.
   - Từ chối sản phẩm.
   - Ẩn sản phẩm.
   - Xóa mềm sản phẩm.
3. Admin categories:
   - CRUD danh mục.
4. Admin orders:
   - Xem tất cả đơn hàng.
   - Lọc theo trạng thái.
   - Xem chi tiết đơn hàng.
5. Admin reviews:
   - Xem đánh giá.
   - Ẩn/xóa mềm đánh giá vi phạm.
6. Admin reports:
   - Tổng người dùng.
   - Tổng seller.
   - Tổng sản phẩm.
   - Tổng đơn hàng.
   - Tổng doanh thu.
   - Sản phẩm bán chạy.
   - Doanh thu theo tháng.
7. Audit logs:
   - Ghi log các hành động quan trọng của admin.

Yêu cầu frontend:
Tạo layout admin dashboard và các trang:
- `/admin`
- `/admin/users`
- `/admin/products`
- `/admin/categories`
- `/admin/orders`
- `/admin/reviews`
- `/admin/reports`

Giao diện:
- Sidebar admin.
- Header.
- Card thống kê.
- Data table có search/filter.
- Modal xác nhận khóa/xóa/duyệt.
- Badge trạng thái.
- Pagination.
- Loading/empty/error state.

Bảo mật:
- Chỉ role admin được vào admin dashboard.
- Frontend kiểm tra role.
- Backend vẫn phải kiểm tra role bằng guard.
```

### Checklist hoàn thành

- [ ] Admin quản lý user.
- [ ] Admin duyệt sản phẩm.
- [ ] Admin quản lý danh mục.
- [ ] Admin xem đơn hàng.
- [ ] Admin quản lý review.
- [ ] Admin xem báo cáo.
- [ ] Chỉ admin truy cập được.

---

## Giai đoạn 8: Review, Search, Filter, Sort, Pagination nâng cao

### Mục tiêu

Hoàn thiện trải nghiệm tìm kiếm và đánh giá sản phẩm.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 8: Review, Search, Filter, Sort, Pagination nâng cao.

Yêu cầu backend:
1. Reviews:
   - User chỉ được đánh giá sản phẩm đã mua.
   - Mỗi user chỉ đánh giá một lần cho một sản phẩm.
   - Có rating từ 1 đến 5.
   - Có nội dung đánh giá.
   - Có trạng thái visible/hidden.
   - Seller xem review của sản phẩm mình.
   - Admin ẩn review vi phạm.
2. Product rating:
   - Tính average rating.
   - Tính review count.
   - Cập nhật khi có review mới.
3. Search nâng cao:
   - Search theo tên sản phẩm.
   - Search theo mô tả.
   - Search theo technology.
   - Search theo seller.
4. Filter:
   - Category.
   - Technology.
   - Price range.
   - Rating.
   - Product status nếu là admin/seller.
5. Sort:
   - latest
   - price_asc
   - price_desc
   - best_selling
   - highest_rating
   - most_reviewed
6. Pagination:
   - page
   - limit
   - total
   - totalPages
   - hasNext
   - hasPrev

Yêu cầu frontend:
1. Cập nhật `/products`:
   - Search realtime có debounce.
   - Filter sidebar.
   - Sort dropdown.
   - Pagination.
   - Query params trên URL.
2. Cập nhật `/products/[slug]`:
   - Hiển thị review list.
   - Form đánh giá nếu user đã mua.
   - Average rating.
   - Review count.
3. Cập nhật seller/admin dashboard:
   - Hiển thị rating/review của sản phẩm.
```

### Checklist hoàn thành

- [ ] User đã mua mới được review.
- [ ] Một user chỉ review một lần.
- [ ] Rating trung bình đúng.
- [ ] Search/filter/sort hoạt động.
- [ ] Pagination đúng.
- [ ] URL query params hoạt động.

---

## Giai đoạn 9: Security, Seed Data, README, Test API

### Mục tiêu

Gia cố bảo mật, tạo dữ liệu mẫu và tài liệu chạy dự án.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 9: Security, Seed Data, README, Test API.

Yêu cầu bảo mật backend:
1. Bcrypt hash password.
2. JWT access token + refresh token.
3. Rate limit API đăng nhập.
4. CORS cấu hình bằng env.
5. Helmet nếu phù hợp.
6. Validate DTO toàn bộ API.
7. Validate file upload:
   - Chỉ ảnh: jpg, jpeg, png, webp.
   - Chỉ source code: zip, rar.
   - Giới hạn dung lượng file.
8. Không trả password/hash token trong response.
9. Không public trực tiếp file source code.
10. API download phải kiểm tra quyền mua hàng.
11. Role Guard cho seller/admin.
12. Owner Guard cho seller product.
13. Soft delete dữ liệu quan trọng.
14. Exception filter thống nhất response lỗi.

Yêu cầu seed data:
1. Seed role:
   - user
   - seller
   - admin
2. Seed tài khoản mẫu:
   - admin@example.com / Admin@123
   - seller@example.com / Seller@123
   - user@example.com / User@123
3. Seed danh mục:
   - Website
   - Template
   - Backend
   - Fullstack
   - Web truyện
   - Web xem phim
   - Dashboard
   - Plugin
   - Script
4. Seed sản phẩm mẫu:
   - Ít nhất 12 sản phẩm.
   - Có category.
   - Có price.
   - Có technology.
   - Có trạng thái approved.
5. Seed review mẫu nếu phù hợp.

Yêu cầu README:   
1. Mô tả dự án.
2. Công nghệ sử dụng.
3. Cấu trúc thư mục.
4. Hướng dẫn cài backend.
5. Hướng dẫn cài frontend.
6. Hướng dẫn tạo database MySQL.
7. Hướng dẫn chạy Prisma migration.
8. Hướng dẫn seed data.
9. Danh sách tài khoản test.
10. Danh sách API chính.
11. Luồng test mua hàng:
    - Register/login.
    - Add to cart.
    - Checkout.
    - Mock payment.
    - Download file.
12. Lưu ý bảo mật.

Yêu cầu test API:
- Liệt kê thứ tự test API bằng Postman/Swagger.
- Ghi rõ method, endpoint, body mẫu.
- Ghi rõ cần token user/seller/admin ở endpoint nào.
```

### Checklist hoàn thành

- [ ] Có seed data.
- [ ] Có tài khoản test.
- [ ] Có README.
- [ ] Có bảo mật upload.
- [ ] Có rate limit.
- [ ] Có CORS.
- [ ] Có hướng dẫn test API.
- [ ] Có hướng dẫn chạy backend/frontend.

---

## Giai đoạn 10: Hoàn thiện UI/UX và kiểm tra toàn dự án

### Mục tiêu

Rà soát lại toàn bộ dự án để hoàn thiện sản phẩm.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 10: Hoàn thiện UI/UX và kiểm tra toàn dự án.

Yêu cầu kiểm tra frontend:
1. Kiểm tra toàn bộ route:
   - /
   - /products
   - /products/[slug]
   - /cart
   - /checkout
   - /login
   - /register
   - /dashboard
   - /dashboard/purchases
   - /dashboard/downloads
   - /seller
   - /seller/products
   - /seller/products/create
   - /seller/orders
   - /seller/revenue
   - /admin
   - /admin/users
   - /admin/products
   - /admin/categories
   - /admin/orders
   - /admin/reviews
   - /admin/reports
2. Kiểm tra responsive trên mobile/tablet/desktop.
3. Kiểm tra loading state.
4. Kiểm tra empty state.
5. Kiểm tra error state.
6. Kiểm tra form validation.
7. Kiểm tra auth redirect:
   - Chưa login không vào dashboard.
   - User không vào seller/admin.
   - Seller không vào admin.
8. Kiểm tra giao diện nhất quán:
   - Button.
   - Input.
   - Card.
   - Table.
   - Badge.
   - Modal.
   - Toast.
9. Tối ưu UI:
   - Khoảng trắng hợp lý.
   - Font dễ đọc.
   - Màu sắc nhẹ.
   - Shadow không quá nặng.
   - Card sản phẩm rõ thông tin.

Yêu cầu kiểm tra backend:
1. Kiểm tra tất cả API auth.
2. Kiểm tra role guard.
3. Kiểm tra seller owner guard.
4. Kiểm tra upload file.
5. Kiểm tra download file sau khi mua.
6. Kiểm tra user chưa mua không tải được file.
7. Kiểm tra admin duyệt sản phẩm.
8. Kiểm tra search/filter/sort/pagination.
9. Kiểm tra order/payment status.
10. Kiểm tra response lỗi thống nhất.

Yêu cầu tối ưu:
1. Loại bỏ code dư thừa.
2. Chuẩn hóa naming.
3. Chuẩn hóa env.
4. Chuẩn hóa API response.
5. Chuẩn hóa TypeScript types.
6. Tách component nếu file quá dài.
7. Tách service/API client nếu bị lặp code.
8. Cập nhật README nếu có thay đổi.
```

### Checklist hoàn thành

- [ ] Tất cả route hoạt động.
- [ ] Tất cả API chính hoạt động.
- [ ] Auth redirect đúng.
- [ ] Role guard đúng.
- [ ] Download bảo mật.
- [ ] UI responsive.
- [ ] README cập nhật.
- [ ] Code sạch hơn.
- [ ] Có checklist kiểm thử cuối.

---

## Giai đoạn 11: API Integration & Mock Removal

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 11: API Integration & Mock Removal.

Mục tiêu:
- Loại bỏ toàn bộ mock data.
- Kết nối frontend với backend API thật.
- Đồng bộ frontend và backend.

Yêu cầu:
1. Tìm toàn bộ mock data trong project:
   - mock products
   - mock categories
   - mock users
   - mock orders
   - mock reviews
   - fake dashboard statistics
2. Tạo hoặc chuẩn hóa:
   - lib/api.ts
   - lib/services/*
   - lib/types/*
3. Kết nối API thật cho:
   - Home page
   - Product list
   - Product detail
   - Login
   - Register
   - Cart
   - Checkout
   - Orders
   - Downloads
   - Seller dashboard
   - Admin dashboard
4. Đồng bộ DTO backend với frontend types.
5. Đồng bộ:
   - pagination
   - search
   - filter
   - sort
6. Đồng bộ authentication:
   - access token
   - refresh token
   - auth middleware
7. Đồng bộ role:
   - user
   - seller
   - admin
8. Loại bỏ hard-code data khỏi page/component.
9. Chuyển mock còn lại vào:
   - lib/mock/
10. Thêm loading state.
11. Thêm error state.
12. Thêm empty state.
13. Kiểm tra toàn bộ route hoạt động với API thật.
```

## Giai đoạn 11: Deployment, Docker, Production Config

### Mục tiêu

Chuẩn bị dự án để có thể triển khai lên môi trường production:

- Docker hóa frontend, backend, database.
- Cấu hình Docker Compose cho local/staging.
- Chuẩn hóa biến môi trường production.
- Cấu hình reverse proxy nếu dùng VPS.
- Chuẩn bị HTTPS/SSL.
- Tạo health check cơ bản.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 11: Deployment, Docker, Production Config.

Yêu cầu deployment:
1. Tạo Dockerfile cho frontend Next.js.
2. Tạo Dockerfile cho backend NestJS.
3. Tạo docker-compose.yml gồm:
   - frontend
   - backend
   - mysql
   - optional: nginx
4. Tạo docker-compose.prod.yml nếu cần tách production.
5. Tạo .dockerignore cho frontend/backend.
6. Cấu hình biến môi trường production:
   - DATABASE_URL
   - JWT_SECRET
   - JWT_REFRESH_SECRET
   - CORS_ORIGIN
   - NEXT_PUBLIC_API_URL
   - UPLOAD_DRIVER
   - STORAGE_* nếu dùng cloud storage ở giai đoạn sau
7. Cấu hình build production:
   - Next.js build.
   - NestJS build.
   - Prisma generate/migrate deploy.
8. Tạo endpoint health check:
   - GET /health
   - Kiểm tra API còn hoạt động.
   - Có thể kiểm tra database nếu phù hợp.
9. Nếu dùng VPS, đề xuất cấu hình Nginx reverse proxy:
   - frontend domain
   - backend API domain hoặc path /api
   - SSL/HTTPS bằng Certbot nếu phù hợp.

Yêu cầu bảo mật production:
- Không commit file .env thật.
- Không public thư mục chứa file source code.
- CORS chỉ cho phép domain frontend.
- Bật Helmet cho backend nếu chưa có.
- Bật rate limit cho endpoint nhạy cảm.

Yêu cầu output:
- Viết đầy đủ Dockerfile/docker-compose.
- Viết cấu hình env example cần bổ sung.
- Viết hướng dẫn deploy từng bước.
- Viết checklist kiểm tra sau deploy.
```

### Checklist hoàn thành

- [ ] Có Dockerfile frontend.
- [ ] Có Dockerfile backend.
- [ ] Có docker-compose.yml.
- [ ] Có `.dockerignore`.
- [ ] Có cấu hình env production.
- [ ] Backend có `/health`.
- [ ] Prisma migrate chạy được trong production.
- [ ] Có hướng dẫn deploy.
- [ ] Không public file source code.

---

## Giai đoạn 12: Testing nâng cao và CI/CD

### Mục tiêu

Tăng độ ổn định của dự án bằng kiểm thử tự động và quy trình CI/CD:

- Unit test cho service quan trọng.
- Integration test cho API chính.
- E2E test cho luồng người dùng quan trọng.
- GitHub Actions để tự động lint, test, build.
- Chuẩn hóa quy trình trước khi merge/deploy.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 12: Testing nâng cao và CI/CD.

Yêu cầu testing backend:
1. Cấu hình Jest cho NestJS nếu chưa có.
2. Viết unit test cho:
   - auth service
   - products service
   - orders service
   - downloads service
   - roles/guards nếu phù hợp
3. Viết integration test cho API:
   - register/login/refresh token
   - tạo sản phẩm với role seller
   - admin duyệt sản phẩm
   - add to cart
   - checkout mock payment
   - download sau khi paid
   - user chưa mua không download được
4. Có test database riêng hoặc hướng dẫn dùng test database.
5. Mock những phần không cần gọi thật như email/storage.

Yêu cầu testing frontend:
1. Cấu hình testing phù hợp cho Next.js.
2. Viết test cho component quan trọng:
   - ProductCard
   - SearchBar
   - FilterSidebar
   - Login form
   - Register form
3. Viết E2E test nếu phù hợp cho các luồng:
   - user xem sản phẩm
   - login
   - add to cart
   - checkout
   - xem download

Yêu cầu CI/CD:
1. Tạo GitHub Actions workflow:
   - install dependencies
   - lint
   - type check
   - test
   - build frontend
   - build backend
2. Tách workflow cho frontend/backend nếu cần.
3. Không đưa secret trực tiếp vào workflow.
4. Hướng dẫn cấu hình GitHub Secrets.
5. Có thể thêm bước deploy nếu môi trường đã sẵn sàng.

Yêu cầu output:
- Viết file test mẫu đầy đủ.
- Viết cấu hình test cần thiết.
- Viết GitHub Actions workflow.
- Viết hướng dẫn chạy test local.
- Viết checklist trước khi deploy.
```

### Checklist hoàn thành

- [ ] Backend có unit test.
- [ ] Backend có integration test cho API chính.
- [ ] Frontend có test component quan trọng.
- [ ] Có E2E test cho luồng mua hàng nếu phù hợp.
- [ ] Có GitHub Actions.
- [ ] CI chạy lint/type check/test/build.
- [ ] Có hướng dẫn chạy test local.
- [ ] Không lộ secret trong CI/CD.

---

## Giai đoạn 13: SEO, Performance, Logging, Monitoring

### Mục tiêu

Tối ưu khả năng hiển thị trên công cụ tìm kiếm, tốc độ tải trang và khả năng theo dõi lỗi production:

- SEO metadata cho các trang quan trọng.
- Open Graph cho chia sẻ mạng xã hội.
- Sitemap và robots.txt.
- Tối ưu performance frontend.
- Logging request/error backend.
- Monitoring và health check.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 13: SEO, Performance, Logging, Monitoring.

Yêu cầu SEO frontend Next.js:
1. Cấu hình metadata mặc định trong app/layout.tsx.
2. Thêm metadata riêng cho:
   - trang chủ
   - danh sách sản phẩm
   - chi tiết sản phẩm
   - danh mục sản phẩm
3. Thêm Open Graph:
   - title
   - description
   - image
   - url
   - type
4. Thêm Twitter card nếu phù hợp.
5. Tạo sitemap.ts.
6. Tạo robots.ts.
7. Tối ưu trang chi tiết sản phẩm:
   - title theo tên sản phẩm
   - description theo mô tả ngắn
   - canonical URL nếu cần
   - ảnh preview làm OG image
8. Thêm structured data JSON-LD nếu phù hợp cho Product.

Yêu cầu performance frontend:
1. Tối ưu image bằng next/image.
2. Tách component client/server hợp lý.
3. Không dùng client component nếu không cần.
4. Tối ưu loading skeleton.
5. Kiểm tra bundle nếu phù hợp.
6. Lazy load phần không quan trọng.

Yêu cầu logging backend:
1. Thêm request logging.
2. Thêm error logging.
3. Không log password/token/file nhạy cảm.
4. Chuẩn hóa format log.
5. Có thể dùng logger mặc định NestJS hoặc Winston/Pino nếu phù hợp.
6. Log các hành động quan trọng:
   - login failed
   - admin duyệt/từ chối sản phẩm
   - checkout
   - download file
   - payout request

Yêu cầu monitoring:
1. Endpoint /health.
2. Kiểm tra trạng thái database trong health check nếu phù hợp.
3. Hướng dẫn tích hợp Sentry hoặc công cụ tương tự nếu cần.
4. Hướng dẫn kiểm tra log production.
```

### Checklist hoàn thành

- [ ] Có metadata mặc định.
- [ ] Trang chi tiết sản phẩm có metadata động.
- [ ] Có Open Graph.
- [ ] Có sitemap.ts.
- [ ] Có robots.ts.
- [ ] Ảnh dùng next/image.
- [ ] Backend có request/error logging.
- [ ] Không log dữ liệu nhạy cảm.
- [ ] Có health check.
- [ ] README có hướng dẫn monitoring.

---

## Giai đoạn 14: Cloud Storage, Email Notification, Password Reset thật

### Mục tiêu

Nâng cấp hệ thống lưu trữ file và thông báo để phù hợp hơn với production:

- Chuyển upload local sang storage driver linh hoạt.
- Hỗ trợ S3-compatible storage, MinIO hoặc Cloudinary tùy loại file.
- Gửi email thật cho các luồng quan trọng.
- Hoàn thiện quên mật khẩu bằng email reset.
- Thêm notification cơ bản trong hệ thống.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 14: Cloud Storage, Email Notification, Password Reset thật.

Yêu cầu cloud storage:
1. Thiết kế storage service dùng driver pattern:
   - local
   - s3
   - minio nếu phù hợp
   - cloudinary cho ảnh nếu phù hợp
2. Không hard-code nhà cung cấp storage trong module sản phẩm.
3. Cấu hình bằng env:
   - UPLOAD_DRIVER
   - STORAGE_ENDPOINT
   - STORAGE_REGION
   - STORAGE_BUCKET
   - STORAGE_ACCESS_KEY
   - STORAGE_SECRET_KEY
   - CLOUDINARY_* nếu dùng Cloudinary
4. Ảnh preview có thể public hoặc signed URL tùy cấu hình.
5. File source code phải private.
6. Download file source code phải đi qua backend để kiểm tra quyền mua hàng.
7. Nếu dùng private object, tạo signed URL ngắn hạn hoặc stream qua backend.
8. Cập nhật bảng product_files/product_images nếu cần lưu storage_key, bucket, mime_type, size.

Yêu cầu email notification:
1. Tạo module notifications hoặc mail.
2. Cấu hình SMTP bằng env:
   - SMTP_HOST
   - SMTP_PORT
   - SMTP_USER
   - SMTP_PASS
   - MAIL_FROM
3. Gửi email cho các luồng:
   - đăng ký tài khoản thành công
   - quên mật khẩu
   - đặt hàng thành công
   - thanh toán thành công
   - sản phẩm được admin duyệt
   - sản phẩm bị admin từ chối
4. Tạo email template đơn giản.
5. Không làm lộ token trong log.

Yêu cầu password reset thật:
1. Tạo token reset password.
2. Lưu hash token hoặc token record trong database.
3. Token có thời hạn.
4. Gửi link reset qua email.
5. API đặt lại mật khẩu phải validate token.
6. Sau khi reset thành công thì token hết hiệu lực.

Yêu cầu frontend:
1. Cập nhật trang forgot-password.
2. Tạo trang reset-password nếu chưa có.
3. Hiển thị trạng thái gửi email thành công/thất bại.
4. Cập nhật toast notification.

Yêu cầu output:
- Viết code storage service.
- Viết code mail/notification service.
- Cập nhật Prisma nếu cần.
- Cập nhật env example.
- Viết hướng dẫn test local bằng SMTP sandbox hoặc Mailtrap nếu phù hợp.
```

### Checklist hoàn thành

- [ ] Có storage service theo driver pattern.
- [ ] Hỗ trợ local và cloud storage.
- [ ] File source code vẫn private.
- [ ] Download vẫn kiểm tra quyền mua hàng.
- [ ] Có mail/notification module.
- [ ] Gửi được email reset password.
- [ ] Gửi email đơn hàng/sản phẩm duyệt/từ chối.
- [ ] Có trang forgot-password/reset-password.
- [ ] Env example được cập nhật.

---

## Giai đoạn 15: Marketplace nâng cao: Policies, Report, Dispute, Seller Payout

### Mục tiêu

Bổ sung các phần cần thiết nếu muốn CodeMarket giống một marketplace thực tế hơn:

- Trang chính sách và điều khoản.
- Báo cáo sản phẩm vi phạm.
- Xử lý tranh chấp buyer/seller.
- Ví seller và yêu cầu rút tiền.
- Lịch sử payout.
- Chuẩn bị nền tảng cho thanh toán thật sau MVP.

### Prompt sử dụng

```text
Tiếp tục dự án CodeMarket. Hãy thực hiện Giai đoạn 15: Marketplace nâng cao: Policies, Report, Dispute, Seller Payout.

Yêu cầu marketplace policies:
1. Tạo các trang public:
   - /terms
   - /privacy
   - /refund-policy
   - /seller-policy
2. Nội dung có thể là bản mẫu ngắn, dễ chỉnh sửa sau.
3. Footer phải liên kết tới các trang chính sách.
4. Không viết nội dung pháp lý quá khẳng định nếu chưa có luật sư kiểm tra.

Yêu cầu report sản phẩm:
1. User có thể báo cáo sản phẩm vi phạm.
2. Lý do report:
   - nội dung vi phạm bản quyền
   - file lỗi/không đúng mô tả
   - spam/lừa đảo
   - nội dung không phù hợp
   - lý do khác
3. Admin xem danh sách report.
4. Admin cập nhật trạng thái report:
   - pending
   - reviewing
   - resolved
   - rejected
5. Admin có thể ẩn sản phẩm từ report.
6. Ghi audit log cho hành động xử lý report.

Yêu cầu dispute buyer/seller:
1. Buyer có thể tạo dispute cho đơn hàng đã mua.
2. Dispute gắn với order/order item/product.
3. Trạng thái dispute:
   - open
   - in_review
   - resolved
   - rejected
4. Buyer, seller và admin xem được thông tin phù hợp với quyền của mình.
5. Admin là người xử lý cuối.
6. Có lịch sử trao đổi/comment cơ bản nếu phù hợp.

Yêu cầu seller payout:
1. Thiết kế bảng seller_wallets.
2. Thiết kế bảng seller_transactions.
3. Thiết kế bảng payout_requests.
4. Seller xem:
   - tổng doanh thu
   - số dư khả dụng
   - số dư đang chờ xử lý
   - lịch sử giao dịch
   - lịch sử rút tiền
5. Seller tạo yêu cầu rút tiền.
6. Admin duyệt/từ chối yêu cầu rút tiền.
7. Trạng thái payout:
   - pending
   - approved
   - rejected
   - paid
8. Có thể dùng thanh toán thủ công ở MVP.
9. Chưa cần tích hợp cổng chuyển tiền thật.

Yêu cầu backend:
1. Tạo module reports.
2. Tạo module disputes.
3. Tạo module payouts hoặc wallet.
4. Cập nhật Prisma schema.
5. Thêm role guard và owner guard phù hợp.
6. Thêm Swagger docs.
7. Thêm audit logs cho hành động admin quan trọng.

Yêu cầu frontend:
1. Tạo trang policy public.
2. Thêm nút report ở trang chi tiết sản phẩm.
3. Tạo form report sản phẩm.
4. Tạo dashboard dispute cho user/seller nếu phù hợp.
5. Cập nhật seller dashboard:
   - /seller/wallet
   - /seller/payouts
6. Cập nhật admin dashboard:
   - /admin/reports
   - /admin/disputes
   - /admin/payouts
7. Có loading/empty/error state.
8. Giao diện đồng nhất Neo-brutalism UI.

Yêu cầu output:
- Cập nhật Prisma schema.
- Viết code backend theo từng module.
- Viết code frontend theo từng trang/component.
- Cập nhật README.
- Viết checklist test cho report/dispute/payout.
```

### Checklist hoàn thành

- [ ] Có trang terms/privacy/refund/seller policy.
- [ ] Footer liên kết tới trang chính sách.
- [ ] User report được sản phẩm.
- [ ] Admin xử lý được report.
- [ ] Buyer tạo được dispute.
- [ ] Admin xử lý được dispute.
- [ ] Seller có wallet.
- [ ] Seller tạo được payout request.
- [ ] Admin duyệt/từ chối payout.
- [ ] Có audit log cho hành động quan trọng.
- [ ] UI đồng nhất Neo-brutalism.

---

# 4. Prompt sửa lỗi trong quá trình làm dự án

## 4.1. Prompt sửa lỗi backend

```text
Tôi đang làm dự án CodeMarket với backend NestJS + Prisma + MySQL. Hiện tại gặp lỗi sau:

[DÁN LỖI Ở ĐÂY]

Đây là đoạn code/file liên quan:

[DÁN CODE Ở ĐÂY]

Yêu cầu:
1. Phân tích nguyên nhân lỗi.
2. Chỉ rõ lỗi nằm ở file/hàm nào.
3. Đưa ra code sửa đầy đủ cho file bị lỗi.
4. Không thay đổi logic không liên quan.
5. Giữ nguyên kiến trúc NestJS module hiện tại.
6. Nếu cần cập nhật Prisma schema hoặc migration thì nói rõ.
7. Nếu lỗi do env/config thì chỉ rõ biến môi trường cần thêm/sửa.
```

---

## 4.2. Prompt sửa lỗi frontend

```text
Tôi đang làm dự án CodeMarket với frontend Next.js + TypeScript + Tailwind CSS + App Router. Hiện tại gặp lỗi sau:

[DÁN LỖI Ở ĐÂY]

Đây là đoạn code/file liên quan:

[DÁN CODE Ở ĐÂY]

Yêu cầu:
1. Phân tích nguyên nhân lỗi.
2. Chỉ rõ lỗi nằm ở component/page/hook nào.
3. Đưa ra code sửa đầy đủ cho file bị lỗi.
4. Không thay đổi giao diện/logic không liên quan.
5. Giữ nguyên App Router.
6. Nếu lỗi do client/server component thì giải thích rõ.
7. Nếu cần thêm `"use client"` thì chỉ rõ lý do.
```

---

## 4.3. Prompt tối ưu code

```text
Hãy tối ưu đoạn code sau trong dự án CodeMarket:

[DÁN CODE Ở ĐÂY]

Yêu cầu:
1. Loại bỏ code dư thừa.
2. Giữ nguyên logic chính.
3. Tách hàm/component nếu cần.
4. Tăng tính dễ đọc.
5. Chuẩn hóa TypeScript type.
6. Không làm thay đổi API contract.
7. Không đổi tên biến/hàm nếu không cần thiết.
8. Sau khi sửa, gửi lại full code của file.
```

---

## 4.4. Prompt tạo UI theo phong cách Neo-brutalism

```text
Hãy thiết kế lại giao diện sau cho dự án CodeMarket theo phong cách Neo-brutalism UI.

Yêu cầu UI:
- Nền sáng, tương phản cao.
- Dùng border đậm, ví dụ border-2 border-black.
- Dùng shadow lệch khối, ví dụ shadow-[4px_4px_0_#000].
- Button, card, input có hình khối rõ ràng.
- Typography mạnh, dễ đọc.
- Màu nhấn nổi bật nhưng không làm giao diện rối.
- Bo góc vừa phải, tránh quá mềm.
- Không dùng glassmorphism.
- Không lạm dụng gradient.
- Responsive desktop/tablet/mobile.
- Có hover state, focus state, active state rõ ràng.
- Có loading state, empty state, error state nếu phù hợp.

Đây là code hiện tại:

[DÁN CODE Ở ĐÂY]

Yêu cầu output:
- Gửi lại full code component/page đã chỉnh.
- Không thay đổi logic API nếu không cần thiết.
- Không thêm thư viện mới nếu không thật sự cần.
```

---

# 5. Thứ tự sử dụng prompt đề xuất

Nên dùng theo thứ tự sau:

1. Prompt tổng.
2. Giai đoạn 0 nếu project còn trống hoặc thiếu file nền tảng.
3. Giai đoạn 1.
4. Giai đoạn 2.
5. Test backend auth.
6. Giai đoạn 3.
7. Test products/uploads.
8. Giai đoạn 4.
9. Test frontend public.
10. Giai đoạn 5.
11. Test luồng mua hàng.
12. Giai đoạn 6.
13. Test seller dashboard.
14. Giai đoạn 7.
15. Test admin dashboard.
16. Giai đoạn 8.
17. Test search/review.
18. Giai đoạn 9.
19. Giai đoạn 10.
20. Giai đoạn 11 nếu cần deploy.
21. Giai đoạn 12 nếu cần testing/CI-CD.
22. Giai đoạn 13 nếu cần SEO/monitoring.
23. Giai đoạn 14 nếu cần cloud storage/email thật.
24. Giai đoạn 15 nếu cần tính năng marketplace nâng cao.
25. Tối ưu code.
26. Viết báo cáo hoặc README cuối.

---

# 6. Gợi ý cấu trúc thư mục cuối cùng

## Frontend

```text
codemarket-frontend/
├── app/
│   ├── (public)/
│   │   ├── page.tsx
│   │   ├── products/
│   │   │   ├── page.tsx
│   │   │   └── [slug]/
│   │   │       └── page.tsx
│   │   ├── categories/
│   │   │   └── [slug]/
│   │   │       └── page.tsx
│   │   ├── terms/
│   │   │   └── page.tsx
│   │   ├── privacy/
│   │   │   └── page.tsx
│   │   ├── refund-policy/
│   │   │   └── page.tsx
│   │   └── seller-policy/
│   │       └── page.tsx
│   ├── (auth)/
│   │   ├── login/
│   │   │   └── page.tsx
│   │   ├── register/
│   │   │   └── page.tsx
│   │   └── forgot-password/
│   │       └── page.tsx
│   ├── dashboard/
│   │   ├── page.tsx
│   │   ├── purchases/
│   │   │   └── page.tsx
│   │   └── downloads/
│   │       └── page.tsx
│   ├── seller/
│   │   ├── page.tsx
│   │   ├── products/
│   │   │   ├── page.tsx
│   │   │   ├── create/
│   │   │   │   └── page.tsx
│   │   │   └── [id]/
│   │   │       └── edit/
│   │   │           └── page.tsx
│   │   ├── orders/
│   │   │   └── page.tsx
│   │   ├── revenue/
│   │   │   └── page.tsx
│   │   ├── wallet/
│   │   │   └── page.tsx
│   │   └── payouts/
│   │       └── page.tsx
│   ├── admin/
│   │   ├── page.tsx
│   │   ├── users/
│   │   │   └── page.tsx
│   │   ├── products/
│   │   │   └── page.tsx
│   │   ├── categories/
│   │   │   └── page.tsx
│   │   ├── orders/
│   │   │   └── page.tsx
│   │   ├── reviews/
│   │   │   └── page.tsx
│   │   ├── reports/
│   │   │   └── page.tsx
│   │   ├── disputes/
│   │   │   └── page.tsx
│   │   └── payouts/
│   │       └── page.tsx
│   ├── cart/
│   │   └── page.tsx
│   ├── checkout/
│   │   └── page.tsx
│   ├── sitemap.ts
│   ├── robots.ts
│   ├── layout.tsx
│   └── globals.css
├── components/
│   ├── common/
│   ├── product/
│   ├── layout/
│   ├── forms/
│   ├── dashboard/
│   └── ui/
├── lib/
│   ├── api.ts
│   ├── auth.ts
│   ├── utils.ts
│   └── constants.ts
├── types/
│   ├── auth.ts
│   ├── product.ts
│   ├── order.ts
│   └── user.ts
├── hooks/
├── middleware.ts
├── Dockerfile
├── .dockerignore
├── .env.example
└── README.md
```

## Backend

```text
codemarket-backend/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── common/
│   │   ├── decorators/
│   │   ├── guards/
│   │   ├── filters/
│   │   ├── interceptors/
│   │   └── dto/
│   ├── config/
│   ├── prisma/
│   ├── auth/
│   ├── users/
│   ├── roles/
│   ├── categories/
│   ├── products/
│   ├── uploads/
│   ├── cart/
│   ├── orders/
│   ├── payments/
│   ├── downloads/
│   ├── reviews/
│   ├── storage/
│   ├── notifications/
│   ├── reports/
│   ├── disputes/
│   ├── payouts/
│   ├── health/
│   ├── seller/
│   └── admin/
├── uploads/
│   ├── images/
│   └── files/
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
└── README.md
```

---

# 7. Ghi chú triển khai thực tế

Khi dùng các prompt trên, không nên yêu cầu AI tạo toàn bộ dự án trong một lần. Nên làm từng giai đoạn, chạy thử, sửa lỗi rồi mới sang giai đoạn tiếp theo.

Thứ tự thực tế nên làm:

1. Giai đoạn 0 nếu project còn trống hoặc thiếu file nền tảng.
2. Backend schema + migration.
3. Backend auth.
4. Backend product/upload.
5. Frontend public.
6. Cart/order/payment/download.
7. Seller dashboard.
8. Admin dashboard.
9. Review/search/filter.
10. Security + README.
11. Tối ưu giao diện và kiểm thử cuối.
12. Deployment nếu cần chạy production.
13. Testing/CI-CD nếu cần quy trình chuyên nghiệp.
14. SEO/logging/monitoring nếu cần public thật.
15. Cloud storage/email thật nếu không muốn dùng local/mock.
16. Marketplace nâng cao nếu cần payout, report, dispute.

Nếu dùng cho đồ án, nên giữ MVP vừa đủ, tránh tích hợp thanh toán thật hoặc payout thật ngay từ đầu. Thanh toán giả lập và rút tiền thủ công sẽ dễ kiểm thử và dễ giải thích hơn.
