import { GUARDS_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { NotFoundException } from "@nestjs/common";
import { RoleName } from "@prisma/client";
import { ROLES_KEY } from "../../src/common/decorators/roles.decorator";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { PaymentsController } from "../../src/payments/payments.controller";
import { PaymentsService } from "../../src/payments/payments.service";

describe("mock payment production boundary", () => {
  it("exposes reconciliation only on the admin route with auth and role guards", () => {
    const handler = PaymentsController.prototype.reconcilePayosPayment;

    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(
      "admin/payments/orders/:orderId/reconcile",
    );
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([RoleName.admin]);
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
  });

  it("rejects mock payment before the service is invoked in production", () => {
    const paymentsService = { payMock: jest.fn() };
    const configService = {
      get: jest.fn().mockReturnValue("production"),
    };
    const controller = new PaymentsController(
      paymentsService as never,
      configService as never,
    );

    expect(() =>
      controller.payMock("buyer-id", { orderId: "order-id", shouldSucceed: true }),
    ).toThrow(NotFoundException);
    expect(paymentsService.payMock).not.toHaveBeenCalled();
  });

  it("keeps the development/test mock flow delegated to the service", async () => {
    const paymentsService = {
      payMock: jest.fn().mockResolvedValue({ id: "payment-id" }),
    };
    const configService = {
      get: jest.fn().mockReturnValue("development"),
    };
    const controller = new PaymentsController(
      paymentsService as never,
      configService as never,
    );

    await expect(
      controller.payMock("buyer-id", { orderId: "order-id", shouldSucceed: false }),
    ).resolves.toEqual({ id: "payment-id" });
    expect(paymentsService.payMock).toHaveBeenCalledWith("buyer-id", {
      orderId: "order-id",
      shouldSucceed: false,
    });
  });

  it("also enforces the production boundary inside the service", async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const service = new PaymentsService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    try {
      await expect(
        service.payMock("buyer-id", { orderId: "order-id", shouldSucceed: true }),
      ).rejects.toThrow(NotFoundException);
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });
});
