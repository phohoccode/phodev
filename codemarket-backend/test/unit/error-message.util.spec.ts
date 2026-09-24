import { HttpStatus } from "@nestjs/common";
import { translateErrorMessage } from "../../src/common/i18n/error-message.util";

describe("translateErrorMessage", () => {
  it.each([
    "Prisma P2028: transaction already closed",
    "P2024: connection pool timeout",
    "Không thể finalization payment intent qua provider webhook",
    "SQL exception with stack trace",
  ])("does not expose technical errors: %s", (message) => {
    expect(
      translateErrorMessage(message, HttpStatus.INTERNAL_SERVER_ERROR),
    ).toBe("Hệ thống đang gặp sự cố. Vui lòng thử lại sau.");
  });

  it("keeps safe, actionable Vietnamese business messages", () => {
    expect(
      translateErrorMessage(
        "Số dư khả dụng không đủ để tạo yêu cầu rút tiền.",
        HttpStatus.BAD_REQUEST,
      ),
    ).toBe("Số dư khả dụng không đủ để tạo yêu cầu rút tiền.");
  });

  it("maps authentication and permission failures", () => {
    expect(translateErrorMessage(undefined, HttpStatus.UNAUTHORIZED)).toBe(
      "Bạn cần đăng nhập để tiếp tục.",
    );
    expect(translateErrorMessage(undefined, HttpStatus.FORBIDDEN)).toBe(
      "Bạn không có quyền thực hiện thao tác này.",
    );
  });
});
