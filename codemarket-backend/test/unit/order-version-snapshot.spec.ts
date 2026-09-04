import { ProductStatus } from "@prisma/client";
import { OrdersService } from "../../src/orders/orders.service";

describe("order product version snapshot", () => {
  it("writes the locked current product file into OrderItem in the checkout transaction", async () => {
    const product = {
      id: "product-1",
      title: "Source Product",
      slug: "source-product",
      price: 100_000,
      sellerId: "seller-1",
      status: ProductStatus.approved,
      deletedAt: null,
      currentProductFileId: "file-v1",
    };
    const tx = {
      order: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: "order-1",
          items: [{ id: "item-1", productId: product.id }],
        }),
      },
      cart: {
        findUnique: jest.fn().mockResolvedValue({
          id: "cart-1",
          items: [
            {
              id: "cart-item-1",
              productId: product.id,
              couponId: null,
              product,
            },
          ],
        }),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: product.id,
            status: ProductStatus.approved,
            deletedAt: null,
            currentProductFileId: "file-v1",
            currentProductFile: {
              id: "file-v1",
              productId: product.id,
              version: "1.0.0",
              publishedAt: new Date("2026-09-01T00:00:00.000Z"),
              deletedAt: null,
            },
          },
        ]),
      },
      $queryRaw: jest.fn().mockResolvedValue([]),
    };
    const prisma = {
      order: { findUnique: jest.fn().mockResolvedValue(null) },
      sellerProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) =>
        callback(tx),
      ),
    };
    const coupons = {
      expireReservations: jest.fn().mockResolvedValue(undefined),
      reconcileCheckoutReservationCapacity: jest.fn().mockResolvedValue([]),
      emitRealtimeNotifications: jest.fn(),
    };
    const service = new OrdersService(
      prisma as never,
      coupons as never,
      {} as never,
    );
    jest
      .spyOn(service, "findOne")
      .mockResolvedValue({ id: "order-1" } as never);

    await service.createFromCart("buyer-1", {
      idempotencyKey: "checkout-version-snapshot-1",
    });

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.order.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          items: {
            create: [
              expect.objectContaining({
                productId: product.id,
                productFileId: "file-v1",
              }),
            ],
          },
        }),
      }),
    );
  });
});
