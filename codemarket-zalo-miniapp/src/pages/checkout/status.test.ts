import { describe, expect, it } from "vitest";
import { paymentStatusLabel, paymentStatusVariant } from "./status";

describe("payment status presentation", () => {
  it("prioritizes terminal order states", () => {
    expect(paymentStatusLabel("paid", "pending")).toBe("Đã thanh toán");
    expect(paymentStatusVariant("refunded")).toBe("neutral");
    expect(paymentStatusLabel("cancelled")).toBe("Đã hủy");
  });

  it("maps provider states to clear UI feedback", () => {
    expect(paymentStatusLabel("pending", "pending", "PROCESSING")).toBe(
      "Đang kiểm tra thanh toán",
    );
    expect(paymentStatusVariant("pending", "pending", "EXPIRED")).toBe(
      "danger",
    );
  });
});
