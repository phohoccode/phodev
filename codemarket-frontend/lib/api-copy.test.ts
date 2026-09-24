import assert from "node:assert/strict";
import test from "node:test";
import {
  getUserFacingApiMessage,
  getUserFacingErrorMessage,
} from "./api";
import { getPaymentStatusLabel } from "./i18n/status-mapper";

const safeFallback = "Không thể hoàn tất thao tác lúc này. Vui lòng thử lại sau.";

test("maps authentication and permission failures to actionable Vietnamese copy", () => {
  assert.equal(
    getUserFacingApiMessage(401),
    "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  );
  assert.equal(
    getUserFacingApiMessage(403),
    "Bạn không có quyền thực hiện thao tác này.",
  );
  assert.equal(getUserFacingApiMessage(404), "Không tìm thấy nội dung này.");
  assert.equal(
    getUserFacingApiMessage(409),
    "Dữ liệu đã thay đổi. Vui lòng tải lại trang rồi thử lại.",
  );
  assert.equal(
    getUserFacingApiMessage(429),
    "Bạn đang thực hiện quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.",
  );
  assert.equal(getUserFacingApiMessage(503), safeFallback);
});

test("never exposes Prisma timeout codes or technical payment errors", () => {
  assert.equal(
    getUserFacingApiMessage(500, {
      message: "Prisma error P2028: transaction already closed",
    }),
    safeFallback,
  );
  assert.equal(
    getUserFacingErrorMessage(
      new Error("P2024: Timed out fetching a new connection from the pool"),
    ),
    safeFallback,
  );
  assert.equal(
    getUserFacingApiMessage(500, { message: "Payment finalization failed" }),
    safeFallback,
  );
  assert.equal(
    getUserFacingApiMessage(500, { message: "Something went wrong" }),
    safeFallback,
  );
  assert.equal(
    getUserFacingApiMessage(500, { message: "Đối soát thất bại" }),
    safeFallback,
  );
});

test("keeps payment status labels user-facing", () => {
  assert.equal(getPaymentStatusLabel("pending"), "Đang chờ thanh toán");
  assert.equal(getPaymentStatusLabel("awaiting_confirmation"), "Đang kiểm tra thanh toán");
  assert.equal(getPaymentStatusLabel("success"), "Đã thanh toán");
  assert.equal(getPaymentStatusLabel("failed"), "Thanh toán thất bại");
  assert.equal(getPaymentStatusLabel("unknown_backend_state"), "Không xác định");
});
