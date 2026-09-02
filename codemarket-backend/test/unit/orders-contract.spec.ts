import { OrdersController } from '../../src/orders/orders.controller';
import { OrdersService } from '../../src/orders/orders.service';

describe('orders endpoint contracts', () => {
  it('keeps the legacy endpoint as an array for the existing Web app', async () => {
    const legacyOrders = [{ id: 'order-1' }];
    const service = {
      findUserOrdersLegacy: jest.fn().mockResolvedValue(legacyOrders),
      findUserOrders: jest.fn(),
    };
    const controller = new OrdersController(service as never);

    await expect(controller.findMine('buyer-1')).resolves.toBe(legacyOrders);
    expect(service.findUserOrdersLegacy).toHaveBeenCalledWith('buyer-1');
    expect(service.findUserOrders).not.toHaveBeenCalled();
  });

  it('exposes pagination on the explicit page resource for the Mini App', async () => {
    const page = {
      items: [{ id: 'order-1' }],
      total: 1,
      page: 2,
      limit: 20,
      totalPages: 2,
      hasNext: false,
      hasPrev: true,
    };
    const service = {
      findUserOrdersLegacy: jest.fn(),
      findUserOrders: jest.fn().mockResolvedValue(page),
    };
    const controller = new OrdersController(service as never);

    await expect(controller.findMinePage('buyer-1', { page: 2, limit: 20 })).resolves.toBe(page);
    expect(service.findUserOrders).toHaveBeenCalledWith('buyer-1', {
      page: 2,
      limit: 20,
    });
  });

  it('returns the complete legacy history instead of truncating at 50 items', async () => {
    const orders = Array.from({ length: 51 }, (_, index) => ({
      id: `order-${index}`,
      userId: 'buyer-1',
      orderNumber: `CM-${index}`,
      status: 'pending',
      subtotal: 100,
      discountTotal: 0,
      total: 100,
      paidAt: null,
      createdAt: new Date(index),
      updatedAt: new Date(index),
      items: [],
      payments: [],
      user: null,
    }));
    const prisma = {
      order: { findMany: jest.fn().mockResolvedValue(orders) },
    };
    const service = new OrdersService(
      prisma as never,
      {} as never,
      {} as never,
    );

    await expect(service.findUserOrdersLegacy('buyer-1')).resolves.toHaveLength(51);
    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'buyer-1', deletedAt: null },
      }),
    );
  });
});
