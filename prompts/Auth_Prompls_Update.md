Tôi đang làm dự án CodeMarket với:
- Frontend: Next.js + TypeScript + Tailwind CSS + App Router
- Backend: NestJS + Prisma + MySQL
- Auth hiện tại: JWT + refresh token, cookie hoặc token flow hiện có

Hãy bổ sung 3 tính năng:
1. Quên mật khẩu / đặt lại mật khẩu
2. Xác thực email khi đăng ký tài khoản
3. Đăng nhập bằng Google

Yêu cầu quan trọng:
- Không làm lại toàn bộ hệ thống auth.
- Không phá login/register hiện tại.
- Giữ role user/seller/admin hiện có.
- Không hard-code secret.
- Không lưu password nếu user đăng nhập bằng Google.
- Không sửa UI không liên quan.
- Nội dung hiển thị phải là tiếng Việt.
- Tài khoản đăng ký bằng email/password phải xác thực email trước khi được đăng nhập hoặc sử dụng các chức năng cần auth.
- Google account có email đã verify từ Google thì được xem là đã xác thực email.
- Token xác thực email và token reset password đều phải lưu dạng hash, có thời hạn và chỉ dùng một lần.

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

PHẦN 2: XÁC THỰC EMAIL KHI ĐĂNG KÝ

Backend NestJS cần có:

1. Cập nhật API `POST /auth/register`
- Giữ nguyên validate dữ liệu đăng ký hiện tại.
- Sau khi tạo user bằng email/password:
  - Lưu user với `emailVerified = false`.
  - Hash password bằng bcrypt như hiện tại.
  - Giữ role mặc định là `user`, không tự động cấp seller/admin.
  - Tạo email verification token.
  - Lưu token dạng hash vào database, không lưu token thô.
  - Token có thời hạn, ví dụ 30 phút hoặc 24 giờ tùy lựa chọn.
  - Gửi email xác thực cho user.
- Không tự động đăng nhập ngay sau khi đăng ký nếu email chưa xác thực.
- Response trả về tiếng Việt, ví dụ:
  "Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản."

2. API `POST /auth/verify-email`
- Nhận:
  - token
- Kiểm tra token hợp lệ, chưa hết hạn, chưa dùng.
- Tìm user theo token hash.
- Cập nhật `emailVerified = true`.
- Cập nhật `emailVerifiedAt = now()` nếu có field này.
- Đánh dấu token đã dùng bằng `usedAt`.
- Không trả token/hash token.
- Response trả về tiếng Việt, ví dụ:
  "Xác thực email thành công. Bạn có thể đăng nhập."

3. API `POST /auth/resend-verification-email`
- Nhận email.
- Nếu email tồn tại và chưa xác thực:
  - Vô hiệu hóa token xác thực email cũ nếu cần.
  - Tạo token mới.
  - Lưu token dạng hash.
  - Gửi lại email xác thực.
- Nếu email không tồn tại hoặc đã xác thực, vẫn trả response chung chung để tránh lộ thông tin.
- Ví dụ response:
  "Nếu tài khoản cần xác thực, hệ thống đã gửi lại email xác thực."

4. Cập nhật API `POST /auth/login`
- Nếu user đăng nhập bằng email/password nhưng `emailVerified = false`:
  - Không cấp access token.
  - Không cấp refresh token.
  - Trả lỗi tiếng Việt, ví dụ:
    "Tài khoản chưa xác thực email. Vui lòng kiểm tra hộp thư."
- Nếu user đã xác thực thì giữ nguyên flow login hiện tại.
- Không ảnh hưởng Google login nếu Google profile đã có email verified.

5. Database/Prisma:
Nếu chưa có field trong bảng users thì thêm:
- emailVerified Boolean @default(false)
- emailVerifiedAt DateTime? nullable

Nếu chưa có bảng email verification token thì thêm:
- email_verification_tokens
  - id
  - userId
  - tokenHash
  - expiresAt
  - usedAt
  - createdAt

Có thể cân nhắc dùng chung một bảng token với type:
- auth_tokens
  - id
  - userId
  - type: `email_verification | password_reset`
  - tokenHash
  - expiresAt
  - usedAt
  - createdAt

Chọn phương án ít phá code nhất. Nếu đã có bảng `password_reset_tokens`, có thể tạo thêm `email_verification_tokens` để dễ hiểu và ít ảnh hưởng.

6. Email:
- Dùng chung mail service với quên mật khẩu.
- Link xác thực email trỏ về frontend:
  `${FRONTEND_URL}/verify-email?token=<raw_token>`
- Nếu chưa cấu hình SMTP, log link verify ra console trong môi trường development.
- Không log token ở production.
- Nội dung email phải là tiếng Việt.

7. Frontend Next.js:
Tạo/cập nhật các trang:
- `/verify-email`
- `/resend-verification-email`

Trang `/register`:
- Sau khi đăng ký thành công, hiển thị thông báo:
  "Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản."
- Không tự động chuyển user vào dashboard nếu chưa verify.
- Có link tới trang gửi lại email xác thực nếu user chưa nhận được email.

Trang `/verify-email`:
- Lấy token từ query URL.
- Gọi `POST /auth/verify-email`.
- Có loading/error/success state.
- Thành công thì hiển thị thông báo tiếng Việt và cho chuyển về `/login`.

Trang `/resend-verification-email`:
- Form nhập email.
- Gọi `POST /auth/resend-verification-email`.
- Luôn hiển thị response chung chung.
- Có loading/error/success state.

8. Header/Auth state:
- User chưa xác thực email không được xem là đã đăng nhập.
- Header vẫn hiển thị Đăng nhập/Đăng ký nếu chưa có session hợp lệ.
- Sau khi verify email và đăng nhập lại, header hiển thị trạng thái đã đăng nhập.

PHẦN 3: ĐĂNG NHẬP BẰNG GOOGLE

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
  - Chỉ chấp nhận profile có email.
  - Ưu tiên kiểm tra `email_verified` từ Google nếu có.
  - Tìm user theo email.
  - Nếu chưa có user thì tạo mới với `emailVerified = true`.
  - Nếu có user rồi thì liên kết Google account nếu phù hợp.
  - Nếu user đã tồn tại nhưng `emailVerified = false`, có thể cập nhật `emailVerified = true` nếu Google xác nhận email đã verified.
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
- emailVerifiedAt nullable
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
- Nếu Google trả về email verified thì tài khoản được xem là đã xác thực email.

6. Frontend Next.js:
Cập nhật trang `/login`:
- Thêm nút “Đăng nhập bằng Google”.
- Nút này điều hướng tới backend:
  `${NEXT_PUBLIC_API_URL}/auth/google`
- Không gọi Google trực tiếp từ frontend.
- Giữ giao diện Neo-brutalism UI.
- Loading/error state nếu cần.
- Nếu login thường trả lỗi chưa xác thực email, hiển thị thông báo tiếng Việt và link tới `/resend-verification-email`.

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
- Email verification token phải được hash.
- Reset token và verification token phải hết hạn.
- Token xác thực email chỉ được dùng một lần.
- Không tiết lộ email có tồn tại hay không khi forgot password hoặc resend verification email.
- Không log dữ liệu nhạy cảm ở production.
- Không cho tài khoản credentials chưa verify email đăng nhập.
- Không tự động verify email nếu không có bằng chứng từ email token hoặc Google verified email.