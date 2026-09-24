import { describe, expect, it } from "vitest";
import {
  apiErrorFromPayload,
  getUserFacingErrorMessage,
  normalizeApiError,
} from "./errors";

describe("API error copy", () => {
  it.each([
    "Prisma P2028: transaction already closed",
    "P2024: connection pool timeout",
    "Không thể finalization payment intent qua provider webhook",
  ])("does not expose technical errors: %s", (message) => {
    const error = apiErrorFromPayload(500, { message });
    expect(getUserFacingErrorMessage(error)).toBe(
      "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.",
    );
    expect(normalizeApiError(error).safeToDisplay).toBe(false);
  });

  it("maps authorization errors to an actionable message", () => {
    const error = apiErrorFromPayload(401, { message: "Unauthorized" });
    expect(getUserFacingErrorMessage(error)).toBe(
      "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    );
  });

  it("keeps safe Vietnamese validation messages", () => {
    const error = apiErrorFromPayload(422, {
      message: "Vui lòng kiểm tra lại số tài khoản.",
    });
    expect(getUserFacingErrorMessage(error)).toBe(
      "Vui lòng kiểm tra lại số tài khoản.",
    );
  });
});
