# CodeMarket Messenger Setup Guide

> Đối chiếu implementation trong repository ngày 2026-09-13. Code/config hiện tại là nguồn sự thật; dashboard Meta có thể thay đổi tên mục.

## 1. Mục tiêu

```text
Facebook Page → Meta Messenger Platform → CodeMarket NestJS backend
                                           ├─ OpenAI Responses API
                                           ├─ allowlisted tools → domain services/MySQL
                                           └─ keyword knowledge index
                ← Messenger Send API ← backend
```

Backend lưu hội thoại/tin nhắn trong MySQL; AI gọi qua `AiService` và tool registry, không truy cập Prisma trực tiếp.

## 2. Yêu cầu trước khi bắt đầu

- Tài khoản Facebook có quyền quản trị Page và quyền nhắn tin (`MESSAGE`); Facebook Page; tài khoản Meta for Developers.
- Meta App có Messenger API/use case phù hợp.
- Backend CodeMarket public qua HTTPS (localhost không nhận webhook từ Meta), MySQL đã cấu hình qua `DATABASE_URL` và migrations phù hợp.
- Quyền cập nhật environment variables trên Render/deployment backend.
- OpenAI API key nếu bật AI; frontend CodeMarket hoạt động nếu bật account linking.
- Node.js/npm để chạy cục bộ. Repository không pin phiên bản qua `engines`, `.nvmrc` hay `.node-version`; dùng Node LTS mà môi trường deploy hỗ trợ và kiểm thử trước.

## 3. Tạo Meta App

1. Vào [Meta for Developers](https://developers.facebook.com/), đăng nhập và chọn My Apps → Create App.
2. Chọn use case nhắn tin/chăm sóc khách hàng trên Messenger (tên lựa chọn có thể thay đổi trong dashboard).
3. Đặt tên app, chọn Business Portfolio nếu Meta yêu cầu hoặc app production cần gắn với doanh nghiệp; chỉ bỏ qua khi dashboard cho phép app thử nghiệm.
4. Thêm/mở Messenger API, kết nối Page, thiết lập webhook và Page Access Token.
5. Thử trước bằng Page và tài khoản có vai trò trong app. Với người dùng/Page production, theo các yêu cầu quyền, xác minh và App Review đang hiển thị trong dashboard.

Tài liệu: [Create an App](https://developers.facebook.com/docs/development/create-an-app/), [Messenger app setup](https://developers.facebook.com/docs/messenger-platform/getting-started/app-setup/), [App Review](https://developers.facebook.com/docs/app-review/).

## 4. Cấu hình Messenger API

Trong Messenger API Settings cấu hình **Webhook** (callback HTTPS + verify token) và **Page Access Token** (để backend gửi tin). Code xử lý Page text messages và các postback được allowlist cho Ice Breakers/Persistent Menu, bỏ qua echo rồi gửi văn bản qua Send API. Subscribe cả `messages` và `messaging_postbacks`; không cần reactions, reads hoặc deliveries cho implementation hiện tại.

## 5. Tạo Verify Token

`META_WEBHOOK_VERIFY_TOKEN` là secret do developer tự tạo, không phải token Meta cấp. Trong PowerShell có thể tạo bằng Node crypto:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Đặt cùng chuỗi tại Render (`META_WEBHOOK_VERIFY_TOKEN`) và Meta (Verify Token); phải khớp chính xác. Không commit secret.

## 6. Lấy Meta App Secret

Trong Meta App Dashboard mở App Settings → Basic → App Secret (có thể cần xác thực lại), đặt vào `META_APP_SECRET` ở backend. Code dùng secret để xác minh `X-Hub-Signature-256` trên raw body. Không commit, đưa vào frontend/tài liệu/chat hay log. Nếu lộ, rotate theo Meta khi khả dụng, cập nhật env và deploy lại.

## 7. Environment Variables

Tên bên dưới đã đối chiếu với `.env.example` và config. Không sao chép `.env` cục bộ sang Render.

### Meta

| Variable                            |    Bắt buộc | Default | Mục đích                                           |
| ----------------------------------- | ----------: | ------- | -------------------------------------------------- |
| `META_APP_SECRET`                   |          Có | —       | Verify chữ ký webhook.                             |
| `META_WEBHOOK_VERIFY_TOKEN`         |          Có | —       | GET verification; tự sinh secret.                  |
| `META_PAGE_ACCESS_TOKEN`            |  Để gửi tin | —       | Token Send API của Page.                           |
| `META_PAGE_ID`                      | Khuyến nghị | —       | Lọc webhook đúng Page; bắt buộc cho profile setup. |
| `META_GRAPH_API_VERSION`            |       Không | `v26.0` | Phiên bản Graph API; format phải là `vN.N`.        |
| `META_MESSENGER_TEST_REPLY_ENABLED` |       Không | `false` | Fixed reply test mode.                             |

### OpenAI

| Variable                   | Default        | Mục đích                                                           |
| -------------------------- | -------------- | ------------------------------------------------------------------ |
| `OPENAI_API_KEY`           | —              | API key server-side, cần khi AI bật; không liên quan ChatGPT Plus. |
| `OPENAI_MODEL`             | `gpt-5.6-luna` | Model ID theo config repository.                                   |
| `OPENAI_REASONING_EFFORT`  | `none`         | Reasoning effort.                                                  |
| `OPENAI_MAX_OUTPUT_TOKENS` | `300`          | Giới hạn output token.                                             |
| `OPENAI_TIMEOUT_MS`        | `8000`         | Timeout request; SDK retry bị tắt.                                 |

### Messenger AI / tools

| Variable                                                         | Default                 | Mục đích                                                  |
| ---------------------------------------------------------------- | ----------------------- | --------------------------------------------------------- |
| `MESSENGER_AI_ENABLED`                                           | `false`                 | Bật gọi OpenAI.                                           |
| `MESSENGER_AI_TOOLS_ENABLED`                                     | `false`                 | Cho phép tool calling.                                    |
| `MESSENGER_AI_MAX_TOOL_ROUNDS` / `MESSENGER_AI_MAX_TOOL_CALLS`   | `4` / `6`               | Giới hạn orchestration.                                   |
| `MESSENGER_AI_TOOL_TIMEOUT_MS` / `MESSENGER_AI_TOTAL_TIMEOUT_MS` | `3000` / `20000`        | Timeout mỗi tool / toàn lượt.                             |
| `MESSENGER_AI_MAX_INPUT_CHARS` / `MESSENGER_AI_MAX_OUTPUT_CHARS` | `4000` / `2000`         | Giới hạn văn bản AI.                                      |
| `AI_TOOL_MAX_SEARCH_RESULTS` / `AI_TOOL_MAX_RESULT_CHARS`        | `5` / `6000`            | Giới hạn kết quả product/tool.                            |
| `MESSENGER_AI_FALLBACK_MESSAGE`                                  | Có trong `.env.example` | Reply dự phòng khi AI bật nhưng model lỗi/thiếu cấu hình. |

### Knowledge

| Variable                         | Default | Mục đích                                        |
| -------------------------------- | ------- | ----------------------------------------------- |
| `MESSENGER_AI_KNOWLEDGE_ENABLED` | `false` | Cho phép `search_knowledge`; cần tools enabled. |
| `KNOWLEDGE_MAX_RESULTS`          | `4`     | Số chunk trả về tối đa.                         |
| `KNOWLEDGE_MAX_CONTEXT_CHARS`    | `6000`  | Kích thước context tối đa.                      |
| `KNOWLEDGE_CHUNK_MAX_CHARS`      | `2000`  | Kích thước chunk index.                         |

### Conversation / linking / handoff

| Variable                                                               | Default      | Mục đích                                                          |
| ---------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------- |
| `MESSENGER_CONVERSATION_MEMORY_ENABLED`                                | `false`      | Đưa recent history/summary vào context; tin nhắn vẫn được lưu DB. |
| `MESSENGER_CONTEXT_RECENT_MESSAGES` / `MESSENGER_CONTEXT_MAX_CHARS`    | `8` / `8000` | Giới hạn lịch sử context.                                         |
| `MESSENGER_SUMMARY_TRIGGER_MESSAGES`                                   | `12`         | Ngưỡng chuẩn bị summary.                                          |
| `MESSENGER_ACCOUNT_LINKING_ENABLED`                                    | `false`      | Bật link account; cần `FRONTEND_URL`.                             |
| `MESSENGER_LINK_TOKEN_TTL_MINUTES` / `MESSENGER_LINK_TOKEN_RATE_LIMIT` | `15` / `3`   | TTL link token và giới hạn issue theo TTL.                        |
| `MESSENGER_PRIVATE_TOOLS_ENABLED`                                      | `false`      | Private tools sau khi link hợp lệ.                                |
| `MESSENGER_HUMAN_HANDOFF_ENABLED`                                      | `false`      | Bật handoff và admin state controls.                              |
| `MESSENGER_ADMIN_REPLY_ENABLED`                                        | `false`      | Cho admin gửi tin nhắn.                                           |

### Worker / email thông báo

Inbound Messenger hiện không có durable worker (mục 20). Handoff email dùng Admin Notification worker riêng; SMTP chỉ cần nếu gửi email, admin inbox vẫn dùng được.

| Variable                                                                | Default trong `.env.example` | Mục đích                                   |
| ----------------------------------------------------------------------- | ---------------------------- | ------------------------------------------ |
| `ADMIN_NOTIFICATION_EMAIL`                                              | trống                        | Recipient; trống thì bỏ qua email an toàn. |
| `ADMIN_NOTIFICATION_WORKER_ENABLED`                                     | `true`                       | Bật delivery worker.                       |
| `ADMIN_NOTIFICATION_POLL_INTERVAL_MS` / `ADMIN_NOTIFICATION_BATCH_SIZE` | `2000` / `10`                | Poll interval/batch.                       |
| `ADMIN_NOTIFICATION_WORKER_CONCURRENCY`                                 | `2`                          | Worker concurrency.                        |
| `ADMIN_NOTIFICATION_MAX_ATTEMPTS`                                       | `3`                          | Số lần thử tối đa.                         |
| `ADMIN_NOTIFICATION_RETRY_BACKOFF_MS`                                   | `60000,300000,900000`        | Backoff theo lần thử.                      |
| `ADMIN_NOTIFICATION_LOCK_TIMEOUT_MS`                                    | `120000`                     | Lease timeout/recovery.                    |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`         | theo `.env.example`          | SMTP credentials/from-address.             |

Backend còn cần `DATABASE_URL`; `FRONTEND_URL` cho link/CORS; `ALLOWED_ORIGINS` có thể dùng để khai báo origin frontend. `BACKEND_URL` là config chung nhưng Messenger controller không dùng nó để dựng callback.

## 8. Webhook Callback URL

`main.ts` bật raw body và global prefix `api`; controller path là `webhooks/meta/messenger`:

- GET `/api/webhooks/meta/messenger`: verification.
- POST `/api/webhooks/meta/messenger`: event receiver.

README và `.env.example` ghi `https://api.phodev.xyz` làm production backend gợi ý. Nếu service hiện vẫn dùng domain này, URL là:

```text
https://api.phodev.xyz/api/webhooks/meta/messenger
```

Nếu Render/domain hiện tại khác, dùng `https://<BACKEND_DOMAIN>/api/webhooks/meta/messenger` với domain HTTPS public thực tế.

## 9. Đăng ký Webhook trên Meta

Trong Messenger API Settings/Webhooks điền Callback URL mục 8 và Verify Token bằng đúng `META_WEBHOOK_VERIFY_TOKEN`, sau đó chọn **Verify and Save**. Tiếp theo subscribe Page vào `messages`. Tên menu có thể thay đổi; implementation chỉ nhận `object=page`, `entry[].messaging[].message.text`, nên không subscribe fields không xử lý.

Tham khảo [Messenger Webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks/) và [Graph API Webhooks](https://developers.facebook.com/docs/graph-api/webhooks/).

## 10. Kết nối Facebook Page và Page Access Token

1. Chọn Page trong Messenger API Settings; cấp quyền Page theo các yêu cầu Meta.
2. Tạo Page Access Token cho đúng Page, lấy Page ID và đặt `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID` trong backend env.
3. Đăng ký Page nhận field `messages`.

Meta Send API yêu cầu Page token với task `MESSAGE` và quyền `pages_messaging`; người nhận phải nhắn Page trong cửa sổ nhắn tin chuẩn hoặc đáp ứng ngoại lệ/chính sách Meta. Token là secret server-side: không Git, frontend, docs, ảnh public hoặc logs. Tham khảo [Meta Send API](https://www.postman.com/meta/messenger-platform-api/folder/vilwbh4/send-api) và [Messenger Send Messages](https://developers.facebook.com/docs/messenger-platform/send-messages/).

## 11. Graph API Version

Code default `META_GRAPH_API_VERSION=v26.0`; biến này được dùng trong URL Send API. Chỉ đổi sau khi xác nhận Meta còn hỗ trợ version đó và đã test app/Page; không hardcode version ở nhiều nơi.

## 12. Cấu hình Render

Trong Render đặt **Root Directory** là `codemarket-backend` (monorepo). `PORT` do web service cung cấp; code fallback `3001` cho local. `NODE_ENV` ảnh hưởng worker vận hành chung của backend.

### Chạy backend local

```powershell
cd codemarket-backend
npm ci
Copy-Item .env.example .env
```

Sửa `.env` local với MySQL local, JWT secrets dành riêng cho dev và các biến Meta/OpenAI cần thử; không dùng production secrets. Sau đó:

```powershell
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

Chỉ chạy `migrate dev` trên database local mới/đã kiểm tra migration history. Nếu Prisma báo drift hoặc migration history divergence, dừng và điều tra; không reset database để làm mất lỗi.

Không tìm thấy `render.yaml` hay Render-specific deploy config. README ghi production domain gợi ý `https://api.phodev.xyz`; kiểm tra domain/service đang hoạt động.

1. Render Dashboard → backend Web Service → Environment: thêm biến cần thiết mục 7, không paste nguyên `.env`.
2. Đảm bảo `DATABASE_URL` đi tới MySQL đã migrate. Nếu frontend khác origin, cấu hình `FRONTEND_URL`/`ALLOWED_ORIGINS` đúng.
3. `package.json` hiện định nghĩa scripts:
   - Build: `npm ci && npx prisma generate && npm run build`
   - Start: `npm run start:prod`

4. Production migration dùng `npx prisma migrate deploy` theo release procedure đã duyệt. Không chạy `migrate dev`/`migrate reset` trên production; nếu history/drift mismatch, dừng xử lý an toàn.
5. Deploy/restart backend, rồi dùng HTTPS domain thực tế làm webhook callback.

## 13. Test Messenger không dùng AI

Đặt `META_MESSENGER_TEST_REPLY_ENABLED=true`, `MESSENGER_AI_ENABLED=false`. Nhắn `hello` (không phân biệt hoa thường) tới Page bằng tài khoản test; nhận fixed reply tiếng Việt được định nghĩa trong `messenger.service.ts`. Text khác `hello` không nhận fixed reply. Test mode không gọi OpenAI và thắng AI flag nếu cả hai cùng true. Sau test, đặt test flag `false` rồi deploy/restart.

## 14. Cấu hình GPT-5.6 Luna

Default theo code:

```env
OPENAI_MODEL=gpt-5.6-luna
OPENAI_REASONING_EFFORT=none
OPENAI_MAX_OUTPUT_TOKENS=300
OPENAI_TIMEOUT_MS=8000
```

Tạo API key ở OpenAI Platform và lưu `OPENAI_API_KEY` chỉ trong backend env. Đây là API billing/key riêng, không phải ChatGPT Plus. Không commit, gửi ra browser hoặc log. Tài liệu: [OpenAI API Quickstart](https://platform.openai.com/docs/quickstart), [Models](https://platform.openai.com/docs/models).

## 15. Bật AI Messenger

Sau khi fixed reply chạy:

```env
META_MESSENGER_TEST_REPLY_ENABLED=false
MESSENGER_AI_ENABLED=true
OPENAI_API_KEY=<OPENAI_API_KEY>
```

| Test reply | AI           | Kết quả                                                         |
| ---------- | ------------ | --------------------------------------------------------------- |
| `true`     | bất kỳ       | Chỉ `hello` nhận fixed reply; AI không chạy.                    |
| `false`    | `false`      | Không gọi OpenAI, không có auto AI reply.                       |
| `false`    | `true` + key | Model trả lời; lỗi/cấu hình thiếu có thể dùng fallback message. |

Khi conversation không AI_ACTIVE, Page bị pause hoặc maintenance active, AI không chạy.

## 16. Bật AI Tools

Bật `MESSENGER_AI_TOOLS_ENABLED=true` cùng AI. Public tools hiện có: `search_products`, `get_product`, `check_stock`, `get_warranty_policy`, `get_refund_policy`. Luồng: Luna → Tool Registry/schema validation → domain service → DB. `check_stock` nghĩa là có file version hiện hành để giao, không phải số lượng tồn vật lý. Product tools chỉ đọc sản phẩm public.

## 17. Knowledge Base

Knowledge là retrieval theo từ khóa/score trên index memory, không phải vector database/embedding RAG. Corpus ghép từ `src/knowledge/customer/customer-knowledge.content.ts` và public policies qua `PublicPolicyService`, có loader allowlist cho nội dung public.

Bật `MESSENGER_AI_TOOLS_ENABLED=true` và `MESSENGER_AI_KNOWLEDGE_ENABLED=true`. Index được dựng khi backend khởi động; sửa customer corpus cần deploy, sửa policy cần restart/redeploy để index trong memory được dựng lại. Public policy là nguồn chuẩn; knowledge không thay dữ liệu live giá/tồn kho/order.

## 18. Liên kết tài khoản Messenger

```text
Facebook PSID → one-time link → đăng nhập CodeMarket → xác nhận
             → MessengerConversation.userId
```

- Frontend: `/account/connect-messenger?token=...`; quản lý connection tại `/dashboard/settings/messenger`.
- Backend: `POST /api/messenger/account-link/confirm` (JWT), `GET /api/messenger/account-link/connections`, `DELETE /api/messenger/account-link/connections/:conversationId`.
- Token ngẫu nhiên, DB chỉ lưu SHA-256 hash; dùng một lần; TTL mặc định 15 phút, giới hạn 3 lần issue trong khoảng TTL.
- Xác nhận cần user đăng nhập, active, chưa xóa và email verified; unlink revoke private access.

PSID tự nó **không phải authentication**. Cần `MESSENGER_ACCOUNT_LINKING_ENABLED=true`, `FRONTEND_URL` đúng và HTTPS frontend.

## 19. Private Tools và Human Handoff

Private tools: `get_my_orders`, `get_order_status`, `get_payment_status`, `get_refund_status`. Cần `MESSENGER_PRIVATE_TOOLS_ENABLED=true`, linking bật và conversation linked; domain service kiểm tra ownership. Không nhận userId từ model/user.

Handoff cần `MESSENGER_AI_TOOLS_ENABLED=true` + `MESSENGER_HUMAN_HANDOFF_ENABLED=true`; gửi admin reply cần thêm `MESSENGER_ADMIN_REPLY_ENABLED=true`. Trạng thái thực tế: `AI_ACTIVE`, `HUMAN_REQUIRED`, `HUMAN_ACTIVE`, `PAUSED`, `CLOSED`. Admin inbox hỗ trợ claim/take-over/reply/return-to-AI/pause/resume/close và Page-level AI pause. Đây là state trong CodeMarket, không phải Meta Handover Protocol.

Khi khách yêu cầu người thật hoặc AI gọi `request_human_support`, conversation chuyển `HUMAN_REQUIRED` và tạo notification idempotent. Admin claim/take-over chuyển quyền xử lý sang người thật; AI bị chặn trong các state không phải `AI_ACTIVE`. Admin gửi reply bằng Send API, rồi có thể return-to-AI để mở lại AI. Conversation/Page pause cũng chặn AI nhưng không dừng webhook ingestion hoặc manual admin send.

Admin API cần JWT + role admin; UI `/admin/messenger`:

| Method | Route                                                 |
| ------ | ----------------------------------------------------- |
| GET    | `/api/admin/messenger/conversations`                  |
| GET    | `/api/admin/messenger/conversations/:id`              |
| POST   | `/api/admin/messenger/conversations/:id/claim`        |
| POST   | `/api/admin/messenger/conversations/:id/take-over`    |
| POST   | `/api/admin/messenger/conversations/:id/messages`     |
| POST   | `/api/admin/messenger/conversations/:id/return-to-ai` |
| POST   | `/api/admin/messenger/conversations/:id/pause`        |
| POST   | `/api/admin/messenger/conversations/:id/resume`       |
| POST   | `/api/admin/messenger/conversations/:id/close`        |
| GET    | `/api/admin/messenger/pages`                          |
| PATCH  | `/api/admin/messenger/pages/:pageId`                  |

Handoff gửi idempotent notification qua Admin Notification service; email có thể dùng worker mục 7.

## 20. Durable Processing / Worker

Chưa có durable queue/worker riêng cho inbound Messenger. Sau xác thực webhook, code dispatch xử lý bằng `setImmediate` trong process; không có durable retry/lease/DEAD-job recovery cho inbound. Có MID dedupe nhưng nó không thay thế queue: sau ACK không nên giả định process restart sẽ replay event.

Admin notification email có DB delivery worker riêng, có polling/retry/backoff/lease recovery. Worker này không xử lý Messenger messages.

## 21. Security Checklist

- POST cần raw body và HMAC-SHA256 `X-Hub-Signature-256`, so sánh timing-safe; GET cần `hub.mode=subscribe` và verify token chính xác.
- Secrets chỉ ở server env; webhook public nhưng POST được verify chữ ký; Page ID lọc event khi cấu hình; bỏ qua echo.
- MID dedupe; tools là allowlist, strict schema/input validation; AI không gọi Prisma.
- Private tools cần linked context và ownership checks; account-link token one-time được hash.
- Admin routes yêu cầu JWT/role admin; handoff suppress AI khi state không AI_ACTIVE/Page paused.
- Message/summary là dữ liệu không tin cậy, không chứng minh identity/ownership/live price/status.
- Tuân thủ quyền, messaging window và policy Meta; không log App Secret, Page token, OpenAI key, verify/link token, password/OTP, raw webhook hay private data.

## 22. Kiểm tra End-to-End

1. **Webhook verify**: Meta Verify and Save thành công.
2. **Fixed reply**: bật test flag, nhắn `hello` nhận fixed reply; nhắn text khác không có fixed reply; tắt test flag.
3. **AI**: bật AI, giữ test flag false; gửi lời chào tiếng Việt và xác nhận reply từ model.
4. **Product search/detail/price**: hỏi sản phẩm public thực có trong DB; giá phải lấy từ catalog tool.
5. **Availability**: xác nhận dựa trên file/version hiện hành, không phải stock vật lý.
6. **Policy/knowledge**: hỏi điều kiện hoàn tiền; policy lấy public policy service; test FAQ nếu knowledge bật.
7. **Private data**: khi chưa linked không trả order/payment riêng; link user, thử tools, unlink và xác nhận revoke.
8. **Human handoff**: nhắn “Cho tôi gặp nhân viên”; admin inbox nhận conversation, claim và reply; AI không chen vào; thử return-to-AI.
9. **Kill switch**: test flag false, `MESSENGER_AI_ENABLED=false`; xác nhận không gọi OpenAI/không AI reply, webhook vẫn có thể nhận/lưu event.

Thử bằng Page/user có quyền trước; người dùng/Page production có thể cần hoàn tất Meta permissions/App Review.

## 23. Kiểm tra Logs

Event hữu ích: `messenger_ai_completed`, `messenger_ai_failed`, `messenger_ai_tool_called`, `messenger_ai_knowledge_searched`, `messenger_send_failed`, `messenger_dispatch_failed`, `messenger_test_reply_failed`, `messenger_handoff_notification_failed`, `admin_notification_queued`.

Webhook trả HTTP 200/`EVENT_RECEIVED` sau verify/dispatch; AI/send bất đồng bộ, nên ACK không chứng minh tin đã gửi. Xem log tiếp theo và trạng thái message. Code log event/status/reason tối thiểu; không dump request body hay token để debug.

## 24. Lỗi thường gặp

| Lỗi                                | Nguyên nhân / kiểm tra                            | Cách sửa                                                                   |
| ---------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------- |
| Meta không validate callback/token | Backend/domain/HTTPS/route/token sai              | Dùng route mục 8, khớp verify token, deploy trước Verify lại.              |
| POST 403 / invalid signature       | `META_APP_SECRET` khác app nhận webhook           | Kiểm tra đúng app và secret trong backend env, redeploy.                   |
| Nhận webhook nhưng không reply     | Flags/state/Page/token sai; event không phải text | Kiểm tra test/AI flags, `META_PAGE_ID`, status và `messenger_send_failed`. |
| Fixed reply không tới              | Chỉ reply `hello` khi test flag bật               | Gửi chính xác `hello`; kiểm tra Page token.                                |
| AI không chạy                      | AI/key/test flag/Page pause/maintenance           | Kiểm tra flags, key/quyền model, trạng thái và `messenger_ai_failed`.      |
| Tools không được gọi               | Tools tắt hoặc scope con chưa đủ                  | Bật tools; linking/private/handoff flags đúng yêu cầu.                     |
| Product not found                  | Sản phẩm không public/không tồn tại               | Thử sản phẩm public thật trong catalog.                                    |
| Không check được order             | Chưa linked hoặc private tools tắt                | Link đúng CodeMarket account; PSID không phải identity.                    |
| Duplicate reply                    | Meta retry hoặc process restart sau ACK           | MID dedupe cho message đã ghi; chưa có durable inbound worker.             |
| Send API fail                      | Page/token/permission/messaging window            | Kiểm tra HTTP status, token đúng Page và policy Meta.                      |
| OpenAI 401 / 429                   | Key/quyền sai hoặc quota/rate limit               | Xoay key hoặc kiểm tra OpenAI project quota/billing.                       |
| Timeout                            | `OPENAI_TIMEOUT_MS`, tool/total timeout           | Kiểm tra timeout/context/tool count; giảm tải hoặc tăng giới hạn hợp lý.   |

## 25. Feature Flag Reference

Các boolean Messenger flag mặc định `false` nếu bỏ trống.

| Flag                                    |                     Default | Effect                                            |
| --------------------------------------- | --------------------------: | ------------------------------------------------- |
| `META_MESSENGER_TEST_REPLY_ENABLED`     |                     `false` | Fixed reply chỉ cho `hello`, precedence cao nhất. |
| `MESSENGER_AI_ENABLED`                  |                     `false` | Cho phép gọi model.                               |
| `MESSENGER_AI_TOOLS_ENABLED`            |                     `false` | Tool calling.                                     |
| `MESSENGER_AI_KNOWLEDGE_ENABLED`        |                     `false` | `search_knowledge` nếu tools cũng bật.            |
| `MESSENGER_CONVERSATION_MEMORY_ENABLED` |                     `false` | Recent history/summary trong AI context.          |
| `MESSENGER_ACCOUNT_LINKING_ENABLED`     |                     `false` | Account-link flow.                                |
| `MESSENGER_PRIVATE_TOOLS_ENABLED`       |                     `false` | Private tools cho linked user.                    |
| `MESSENGER_HUMAN_HANDOFF_ENABLED`       |                     `false` | Request handoff/admin state controls.             |
| `MESSENGER_ADMIN_REPLY_ENABLED`         |                     `false` | Admin gửi reply.                                  |
| `ADMIN_NOTIFICATION_WORKER_ENABLED`     | `true` trong `.env.example` | Email notification delivery worker.               |

Private tools cần linking + linked context; knowledge cần tools; handoff cần tools và handoff flag.

## 26. Cấu hình production đề xuất

Placeholder, không phải credential. Chỉ bật từng nhóm sau khi test và có quyền tương ứng.

```env
META_APP_SECRET=<META_APP_SECRET>
META_WEBHOOK_VERIFY_TOKEN=<RANDOM_VERIFY_TOKEN>
META_PAGE_ACCESS_TOKEN=<PAGE_ACCESS_TOKEN>
META_PAGE_ID=<PAGE_ID>
META_GRAPH_API_VERSION=v26.0
META_MESSENGER_TEST_REPLY_ENABLED=false

FRONTEND_URL=https://phodev.xyz
ALLOWED_ORIGINS=https://phodev.xyz,https://www.phodev.xyz

OPENAI_API_KEY=<OPENAI_API_KEY>
OPENAI_MODEL=gpt-5.6-luna
OPENAI_REASONING_EFFORT=none
OPENAI_MAX_OUTPUT_TOKENS=300
OPENAI_TIMEOUT_MS=8000

MESSENGER_AI_ENABLED=true
MESSENGER_AI_TOOLS_ENABLED=true
MESSENGER_AI_KNOWLEDGE_ENABLED=true
MESSENGER_CONVERSATION_MEMORY_ENABLED=true
MESSENGER_ACCOUNT_LINKING_ENABLED=true
MESSENGER_PRIVATE_TOOLS_ENABLED=true
MESSENGER_HUMAN_HANDOFF_ENABLED=true
MESSENGER_ADMIN_REPLY_ENABLED=true
```

Không thêm DB credentials, SMTP password hoặc secret thật vào guide; cấu hình trực tiếp trong secret store.

## 27. Khi secret bị lộ

- OpenAI key: revoke, tạo key mới, cập nhật backend env, redeploy và rà soát usage.
- Page token: revoke/tạo lại theo Meta, cập nhật `META_PAGE_ACCESS_TOKEN`, redeploy/test.
- App Secret: rotate theo tùy chọn Meta nếu khả dụng, cập nhật backend, redeploy/verify webhook.
- Verify token: tạo token mới rồi cập nhật đồng thời ở backend và Meta.

## 28. Checklist trước khi bật Page thật

- [ ] App/Messenger API/Page và quyền cần thiết đã cấu hình.
- [ ] HTTPS callback verify thành công; Page subscribe `messages` và `messaging_postbacks`.
- [ ] App Secret, Verify Token, Page token, Page ID đặt ở backend env.
- [ ] Fixed reply test pass; test flag đã tắt.
- [ ] OpenAI và AI kill switch đã test.
- [ ] Tools/catalog/policy/knowledge test nếu bật.
- [ ] Linking, private ownership, unlink test nếu bật.
- [ ] Handoff/admin claim/reply/pause test nếu bật.
- [ ] Email notification test nếu bật SMTP/worker.
- [ ] Đã hiểu inbound Messenger chưa có durable worker.
- [ ] Logs không chứa secrets/raw link token/private payload.
- [ ] Backend build và unit tests pass; Meta App Review/quyền production hoàn tất nếu yêu cầu.

## 29. Tắt AI khẩn cấp

Đặt `META_MESSENGER_TEST_REPLY_ENABLED=false`, rồi `MESSENGER_AI_ENABLED=false` và redeploy/restart. `canAiRespond` sẽ chặn OpenAI và AI reply; webhook vẫn có thể nhận/lưu inbound. Page-level pause cũng có trong admin inbox (`/admin/messenger`, hoặc `PATCH /api/admin/messenger/pages/:pageId`) khi handoff/admin đang bật. Tắt AI tự động không cấm admin gửi tay; nếu test flag còn bật thì `hello` vẫn có fixed reply, nên phải tắt test mode trước.

## 30. Thứ tự setup nhanh

1. Tạo Meta App/use case Messenger; kết nối Page.
2. Lấy App Secret, Page token, Page ID; tự tạo verify token.
3. Đặt secrets/env trên Render, kiểm tra MySQL và frontend origin.
4. Deploy backend HTTPS; đăng ký callback và subscribe `messages`, `messaging_postbacks`.
5. Test fixed reply `hello`, sau đó tắt test mode.
6. Cấu hình OpenAI, bật/test AI.
7. Bật/test tools, knowledge, memory, account linking/private tools và handoff từng nhóm.
8. Rà logs, checklist và quyền Meta trước khi bật traffic Page thật.

## 31. Ice Breakers và Persistent Menu

**Ice Breakers** là tối đa 4 câu hỏi ngắn được Messenger hiển thị để người dùng bắt đầu hội thoại với Page. CodeMarket dùng định dạng localized hiện tại của Messenger Profile API với locale `default`:

1. `Tìm source code`
2. `Kiểm tra đơn hàng`
3. `Hướng dẫn thanh toán`
4. `Gặp nhân viên hỗ trợ`

**Persistent Menu** luôn có thể mở trong cuộc trò chuyện và gồm 4 mục phẳng:

1. `Tìm source code`
2. `Đơn hàng của tôi`
3. `Chính sách & hỗ trợ`
4. `Gặp nhân viên`

Messenger Profile API hiện cho phép tối đa 20 top-level menu items, nên cấu hình này không cần submenu. Persistent Menu yêu cầu Get Started đã được đặt; setup command cấu hình Get Started với payload tìm sản phẩm. Khi Ice Breakers và Get Started cùng tồn tại, Ice Breakers có độ ưu tiên cao hơn trên welcome screen.

Các nút trả về webhook `messaging_postbacks`. Backend chỉ nhận 4 payload allowlist, chuyển chúng thành intent và nội dung tiếng Việt an toàn rồi tái sử dụng các flow hiện có:

| Payload                  | Flow                                                      |
| ------------------------ | --------------------------------------------------------- |
| `PHODEV_SEARCH_PRODUCTS` | AI và public product-search tools                         |
| `PHODEV_MY_ORDERS`       | Account link nếu chưa liên kết; private order nếu đã link |
| `PHODEV_PAYMENT_HELP`    | AI và knowledge/policy thanh toán                         |
| `PHODEV_HUMAN_SUPPORT`   | Human handoff state machine                               |

Postback không nhận dạng bị bỏ qua. ID lưu inbound được băm ổn định từ sender, Page, timestamp và payload; một event Meta retry sẽ không chạy action hoặc gửi reply lần hai.

## 32. Setup, cập nhật và reset Messenger Profile

Chạy từ `codemarket-backend` trong môi trường có `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID` và `META_GRAPH_API_VERSION`:

```bash
npm run messenger:setup-profile
```

Command xác minh Page Access Token thuộc đúng `META_PAGE_ID`, sau đó gửi toàn bộ `get_started`, `ice_breakers` và `persistent_menu` trong một lần POST. Có thể chạy lại cùng command để cập nhật hoặc đồng bộ cấu hình; cùng input tạo cùng profile nên an toàn khi chạy nhiều lần.

Để xóa đúng ba field do CodeMarket quản lý:

```bash
npm run messenger:reset-profile
```

Không chạy reset trên Page thật nếu chưa chủ ý xóa menu/starters. Cả hai command dùng Bearer header, không đưa token vào URL và không log token hay Authorization header. Khi Meta từ chối, log chỉ gồm HTTP status, Meta error code, error subcode và trace ID.

### Verify trên Messenger

1. Đảm bảo webhook Page đã subscribe `messages` và `messaging_postbacks`.
2. Chạy setup command và kiểm tra event `messenger_profile_setup_succeeded`.
3. Dùng một tài khoản test chưa từng nhắn Page, mở Messenger Page và kiểm tra 4 Ice Breakers.
4. Bấm từng Ice Breaker; xác nhận search/payment dùng flow công khai, order chưa link mở account-link, order đã link dùng dữ liệu riêng đúng tài khoản, và human support tạo handoff.
5. Mở Persistent Menu trong conversation hiện có và thử 4 mục.
6. Cập nhật copy/payload trong `messenger-profile.service.ts` hoặc `messenger-conversation-starters.ts`, deploy backend rồi chạy lại setup command. Meta có thể cần thời gian để cập nhật UI phía client.

### Tài liệu Meta liên quan

- [Messenger Profile API](https://developers.facebook.com/documentation/business-messaging/messenger-platform/reference/messenger-profile-api)
- [Ice Breakers reference](https://developers.facebook.com/documentation/business-messaging/messenger-platform/reference/messenger-profile-api/ice-breakers)
- [Persistent Menu](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages/persistent-menu)
- [messaging_postbacks webhook](https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks/webhook-events/messaging_postbacks)

### Tài liệu chính thức

- [Meta for Developers](https://developers.facebook.com/)
- [Create an App](https://developers.facebook.com/docs/development/create-an-app/)
- [Messenger Platform app setup](https://developers.facebook.com/docs/messenger-platform/getting-started/app-setup/)
- [Messenger Platform Webhooks](https://developers.facebook.com/docs/messenger-platform/webhooks/)
- [Meta Send API reference](https://www.postman.com/meta/messenger-platform-api/folder/vilwbh4/send-api)
- [OpenAI API Quickstart](https://platform.openai.com/docs/quickstart)
- [OpenAI Models](https://platform.openai.com/docs/models)

## 33. Quality regression và A/B runtime

Regression deterministic có 50 câu tiếng Việt trong `test/fixtures/messenger-ai-quality.cases.ts`. Bộ này kiểm tra intent/source/tool cho refund, warranty, payment, products, availability, order/private data, account linking, handoff, follow-up, complaint recovery và câu mơ hồ:

```bash
npm run test:unit -- --runTestsByPath test/unit/messenger-ai-quality.spec.ts
```

QA live so sánh cùng 12 case đại diện giữa `none / 300 / 8000` và `low / 600 / 15000`:

```bash
npm run messenger:qa-quality -- --live
```

Command live chỉ in tên case, tool đã chọn, số token, latency và lỗi provider đã lọc; không in API key, Authorization header hoặc nội dung private. Đây là test có gọi OpenAI và phát sinh usage. Không đổi production reasoning/token/timeout chỉ dựa trên một lần chạy lỗi hoặc sample quá nhỏ.

Operational logs dùng các event:

- `messenger_ai_request`: model, prompt version, reasoning, output budget, tool choice/names, intent và các boolean capability hiện tại.
- `messenger_ai_tool_called`: tool name, duration, status, timeout và kích thước kết quả; không chứa arguments/result payload.
- `messenger_ai_completed`: intent, knowledge hits, tool calls/successes, fallback reason, latency và token usage.
- `messenger_ai_failed`: nhóm lỗi provider/runtime và fallback reason an toàn.

Khi deploy, đối chiếu log runtime với cấu hình Render. Nếu không có evidence từ runtime thì không suy luận production đang dùng giá trị trong local `.env`.
