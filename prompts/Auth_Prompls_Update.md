Tôi đang làm dự án CodeMarket với:
- Frontend: Next.js + TypeScript + Tailwind CSS + App Router
- Backend: NestJS + Prisma + MySQL
- Auth hiện tại: JWT + refresh token, cookie hoặc token flow hiện có

Hãy bổ sung 2 tính năng:
1. Quên mật khẩu / đặt lại mật khẩu
2. Đăng nhập bằng Google

Yêu cầu quan trọng:
- Không làm lại toàn bộ hệ thống auth.
- Không phá login/register hiện tại.
- Giữ role user/seller/admin hiện có.
- Không hard-code secret.
- Không lưu password nếu user đăng nhập bằng Google.
- Không sửa UI không liên quan.
- Nội dung hiển thị phải là tiếng Việt.

PHẦN 1: QUÊN MẬT KHẨU

Backend NestJS cần có:

1. API `POST /auth/forgot-password`
- Nhận email.
- Nếu email tồn tại, tạo reset token.
- Lưu token dạng hash vào database, không lưu token thô.
- Token có thời hạn, ví dụ 15 phút hoặc 30 phút.
- Trả response chung chung để tránh lộ email có tồn tại hay không.
- Ví dụ response:
  "Nếu email tồn tại, hệ thống đã gửi hướng dẫn đặt lại mật khẩu."

2. API `POST /auth/reset-password`
- Nhận:
  - token
  - newPassword
  - confirmPassword
- Kiểm tra token hợp lệ, chưa hết hạn, chưa dùng.
- Hash password mới bằng bcrypt.
- Cập nhật password user.
- Đánh dấu reset token đã dùng.
- Thu hồi refresh token cũ nếu có.
- Không trả password/hash token.

3. Database/Prisma:
Nếu chưa có bảng reset token thì thêm:
- password_reset_tokens
  - id
  - userId
  - tokenHash
  - expiresAt
  - usedAt
  - createdAt

4. Email:
- Nếu project chưa có email thật, tạo mail service dạng adapter.
- Cho phép cấu hình qua env:
  - SMTP_HOST
  - SMTP_PORT
  - SMTP_USER
  - SMTP_PASS
  - MAIL_FROM
  - FRONTEND_URL
- Nếu chưa cấu hình SMTP, log link reset ra console trong môi trường development.
- Không log token ở production.

5. Frontend Next.js:
Tạo/cập nhật các trang:
- `/forgot-password`
- `/reset-password`

Trang `/forgot-password`:
- Form nhập email.
- Gọi `POST /auth/forgot-password`.
- Hiển thị thông báo tiếng Việt.
- Có loading/error/success state.

Trang `/reset-password`:
- Lấy token từ query URL.
- Form nhập mật khẩu mới và xác nhận mật khẩu.
- Validate:
  - mật khẩu tối thiểu 8 ký tự
  - confirm password phải khớp
- Gọi `POST /auth/reset-password`.
- Thành công thì redirect về `/login`.

PHẦN 2: ĐĂNG NHẬP BẰNG GOOGLE

Backend NestJS cần có:

1. Cấu hình Google OAuth:
Thêm env:
- GOOGLE_CLIENT_ID=
- GOOGLE_CLIENT_SECRET=
- GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback
- FRONTEND_URL=http://localhost:3000

2. Cài/cấu hình passport Google nếu phù hợp:
- passport-google-oauth20
- @nestjs/passport
- passport

3. API cần có:
- `GET /auth/google`
  - Redirect user tới Google login.
- `GET /auth/google/callback`
  - Nhận thông tin Google profile.
  - Tìm user theo email.
  - Nếu chưa có user thì tạo mới.
  - Nếu có user rồi thì liên kết Google account nếu phù hợp.
  - Tạo access token + refresh token theo flow hiện tại.
  - Set cookie auth giống login thường nếu project đang dùng cookie.
  - Redirect về frontend, ví dụ:
    `/auth/callback?success=true`
    hoặc `/dashboard`

4. Database/Prisma:
Kiểm tra bảng users hiện tại. Nếu cần thì bổ sung:
- provider: `credentials | google`
- googleId nullable
- avatarUrl nullable
- emailVerified boolean
- password nullable nếu user tạo bằng Google

Hoặc nếu muốn chuẩn hơn, tạo bảng:
- oauth_accounts
  - id
  - userId
  - provider
  - providerAccountId
  - createdAt

Chọn cách phù hợp với kiến trúc hiện tại, ưu tiên ít phá code nhất.

5. Quy tắc account:
- Nếu email đã tồn tại bằng đăng ký thường, cho phép liên kết Google theo email.
- Không tạo trùng user cùng email.
- Nếu user Google chưa có role thì mặc định role là `user`.
- Không cấp seller/admin tự động.
- Không yêu cầu password với tài khoản Google.
- Nếu user Google muốn đổi mật khẩu sau này thì xử lý riêng, không cần làm ở bước này.

6. Frontend Next.js:
Cập nhật trang `/login`:
- Thêm nút “Đăng nhập bằng Google”.
- Nút này điều hướng tới backend:
  `${NEXT_PUBLIC_API_URL}/auth/google`
- Không gọi Google trực tiếp từ frontend.
- Giữ giao diện Neo-brutalism UI.
- Loading/error state nếu cần.

Tạo/cập nhật trang:
- `/auth/callback`
  - Gọi `/auth/me` để lấy user hiện tại nếu dùng cookie httpOnly.
  - Cập nhật auth state.
  - Redirect về `/dashboard`.
  - Nếu lỗi thì redirect về `/login`.

7. Header/Auth state:
- Sau khi đăng nhập bằng Google, header phải hiển thị trạng thái đã đăng nhập.
- Không còn hiện Đăng nhập/Đăng ký.
- Reload trang vẫn giữ đăng nhập nếu cookie còn hợp lệ.
- Logout phải clear cookie/token giống login thường.

BẢO MẬT

- Không lưu Google client secret ở frontend.
- Không trả refresh token ra URL.
- Không đưa token vào query string nếu dùng cookie.
- Cookie cần httpOnly nếu auth hiện tại đang dùng cookie.
- CORS phải cho phép credentials nếu dùng cookie.
- Reset password token phải được hash.
- Reset token phải hết hạn.
- Không tiết lộ email có tồn tại hay không.
- Không log dữ liệu nhạy cảm ở production.

YÊU CẦU OUTPUT

## 1. Audit auth hiện tại
- Login/register hiện tại đang hoạt động thế nào.
- Token đang lưu ở đâu.
- User schema hiện tại có gì.
- Cần thay đổi database gì.

## 2. Kế hoạch triển khai
Chia rõ:
- Backend forgot password
- Frontend forgot password
- Backend Google OAuth
- Frontend Google login
- Prisma migration
- Env cần thêm

## 3. File đã tạo/sửa
Liệt kê đầy đủ.

## 4. Full code
Gửi full code các file đã tạo/sửa.

## 5. Prisma migration
Nếu có sửa schema, gửi schema cập nhật và lệnh:
- `npx prisma migrate dev --name add_password_reset_google_oauth`
- `npx prisma generate`

## 6. Env example
Cập nhật `.env.example` backend/frontend.

Backend:
- GOOGLE_CLIENT_ID=
- GOOGLE_CLIENT_SECRET=
- GOOGLE_CALLBACK_URL=
- FRONTEND_URL=
- SMTP_HOST=
- SMTP_PORT=
- SMTP_USER=
- SMTP_PASS=
- MAIL_FROM=

Frontend:
- NEXT_PUBLIC_API_URL=

## 7. Checklist test

Quên mật khẩu:
- Nhập email tồn tại.
- Nhập email không tồn tại.
- Link reset hết hạn.
- Token reset dùng lại lần 2 bị từ chối.
- Mật khẩu mới đăng nhập được.
- Mật khẩu cũ không đăng nhập được.

Google login:
- Bấm “Đăng nhập bằng Google”.
- Google redirect về backend callback.
- Backend tạo/link user.
- User được redirect về frontend.
- Header hiển thị đã đăng nhập.
- `/auth/me` trả đúng user.
- Role mặc định là user.
- Logout hoạt động.
- Không tạo trùng user cùng email.