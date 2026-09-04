import { BadRequestException } from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleName,
} from '@prisma/client';
import { OrdersService } from '../../src/orders/orders.service';
import { PaymentsService } from '../../src/payments/payments.service';

function createPaymentsService() {
  const tx = {
    payment: {
      findUnique: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn(),
    },
    order: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
    },
    cartItem: { deleteMany: jest.fn() },
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
  const prisma = {
    order: { findUnique: jest.fn() },
    payment: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(async (work: unknown) => {
      if (typeof work === 'function') {
        return (work as (value: typeof tx) => unknown)(tx);
      }
      return Promise.all(work as Promise<unknown>[]);
    }),
  };
  const payosService = {
    getPaymentLink: jest.fn(),
    verifyWebhook: jest.fn(),
  };
  const couponsService = {
    releaseOrderRedemptions: jest.fn(),
    reconcilePaidOrderRedemptions: jest.fn().mockResolvedValue([]),
  };
  const walletService = { recordPayosSale: jest.fn().mockResolvedValue(undefined) };
  const service = new PaymentsService(
    prisma as never,
    payosService as never,
    walletService as never,
    {} as never,
    couponsService as never,
    {} as never,
    undefined,
  );
  return { service, prisma, payosService, couponsService, walletService, tx };
}

function pendingPayment() {
  return {
    id: 'payment-1',
    orderId: 'order-1',
    userId: 'buyer-1',
    method: PaymentMethod.payos,
    status: PaymentStatus.pending,
    amount: 100,
    orderCode: 123,
    providerTransactionId: 'link-1',
    checkoutUrl: 'https://payos.example/checkout',
    expiredAt: new Date(Date.now() + 60_000),
    providerData: null,
    order: { id: 'order-1', status: OrderStatus.pending },
  };
}

function providerPayment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'link-1',
    orderCode: 123,
    amount: 100,
    amountPaid: 100,
    amountRemaining: 0,
    status: 'PAID',
    transactions: [{ reference: 'reference-1' }],
    ...overrides,
  };
}

describe('PayOS reconciliation safety', () => {
  it('finalizes a PAID provider result only after all amounts match', async () => {
    const { service, prisma, payosService } = createPaymentsService();
    const payment = pendingPayment();
    payosService.getPaymentLink.mockResolvedValue(providerPayment());
    prisma.payment.findFirst.mockResolvedValue(payment);
    jest
      .spyOn(service, 'getOrderPaymentStatus')
      .mockResolvedValueOnce({ status: OrderStatus.pending } as never)
      .mockResolvedValueOnce({ status: OrderStatus.paid } as never);
    const storeProviderStatus = jest
      .spyOn(service as any, 'storeProviderStatus')
      .mockResolvedValue(undefined);
    const finalizePayosPayment = jest
      .spyOn(service as any, 'finalizePayosPayment')
      .mockResolvedValue(undefined);

    await expect(
      service.reconcilePayosPayment('buyer-1', RoleName.user, 'order-1'),
    ).resolves.toEqual({ status: OrderStatus.paid });
    expect(storeProviderStatus).toHaveBeenCalledWith(
      payment.id,
      expect.objectContaining({ status: 'PAID', amountPaid: 100 }),
    );
    expect(finalizePayosPayment).toHaveBeenCalledWith(
      payment.id,
      expect.objectContaining({ amount: 100, orderCode: 123 }),
    );
  });

  it('rejects a provider amount mismatch without mutating payment state', async () => {
    const { service, prisma, payosService } = createPaymentsService();
    payosService.getPaymentLink.mockResolvedValue(providerPayment({ amount: 99 }));
    prisma.payment.findFirst.mockResolvedValue(pendingPayment());
    jest.spyOn(service, 'getOrderPaymentStatus').mockResolvedValueOnce({
      status: OrderStatus.pending,
    } as never);
    const storeProviderStatus = jest
      .spyOn(service as any, 'storeProviderStatus')
      .mockResolvedValue(undefined);

    await expect(
      service.reconcilePayosPayment('buyer-1', RoleName.user, 'order-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storeProviderStatus).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('marks PAID with a wrong amountPaid as failed and never leaves pending+PAID', async () => {
    const { service, prisma, payosService, tx } = createPaymentsService();
    payosService.getPaymentLink.mockResolvedValue(
      providerPayment({ amountPaid: 90, amountRemaining: 10 }),
    );
    prisma.payment.findFirst.mockResolvedValue(pendingPayment());
    tx.payment.findUnique.mockResolvedValue({ orderId: 'order-1', providerData: null });
    jest.spyOn(service, 'getOrderPaymentStatus').mockResolvedValueOnce({
      status: OrderStatus.pending,
    } as never);

    await expect(
      service.reconcilePayosPayment('buyer-1', RoleName.user, 'order-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'payment-1', status: PaymentStatus.pending },
        data: expect.objectContaining({
          status: PaymentStatus.failed,
          providerData: expect.objectContaining({
            status: 'PAID',
            amountPaid: 90,
            reconciliationState: 'amount_mismatch',
          }),
        }),
      }),
    );
    expect(prisma.payment.updateMany).not.toHaveBeenCalled();
  });

  it('does not call PayOS again after a successful webhook/reconcile transition', async () => {
    const { service, prisma, payosService } = createPaymentsService();
    const paid = { status: OrderStatus.paid, paymentAction: 'NONE' };
    jest.spyOn(service, 'getOrderPaymentStatus').mockResolvedValue(paid as never);

    await expect(
      service.reconcilePayosPayment('buyer-1', RoleName.user, 'order-1'),
    ).resolves.toBe(paid);
    expect(prisma.payment.findFirst).not.toHaveBeenCalled();
    expect(payosService.getPaymentLink).not.toHaveBeenCalled();
  });

  it('uses the same guarded finalizer when a webhook arrives after reconciliation', async () => {
    const { service, prisma, payosService } = createPaymentsService();
    const payment = pendingPayment();
    const webhookData = {
      orderCode: 123,
      amount: 100,
      code: '00',
      reference: 'reference-1',
      paymentLinkId: 'link-1',
    };
    payosService.verifyWebhook.mockResolvedValue(webhookData);
    prisma.payment.findFirst.mockResolvedValue(payment);
    const finalizePayosPayment = jest
      .spyOn(service as any, 'finalizePayosPayment')
      .mockResolvedValue(undefined);

    await expect(service.handlePayosWebhook({ data: webhookData })).resolves.toEqual({
      success: true,
    });
    expect(finalizePayosPayment).toHaveBeenCalledWith(payment.id, webhookData);
  });

  it('exposes RETRY rather than RESUME after a failed amount reconciliation', () => {
    const service = new OrdersService({} as never, {} as never, {} as never);
    const result = (service as any).serializeOrder({
      id: 'order-1',
      userId: 'buyer-1',
      orderNumber: 'CM-1',
      status: OrderStatus.pending,
      subtotal: 100,
      discountTotal: 0,
      total: 100,
      paidAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      items: [],
      payments: [
        {
          id: 'payment-1',
          orderId: 'order-1',
          amount: 100,
          method: PaymentMethod.payos,
          status: PaymentStatus.failed,
          checkoutUrl: 'https://payos.example/checkout',
          providerData: { status: 'PAID', reconciliationState: 'amount_mismatch' },
        },
      ],
      couponRedemptions: [],
    });

    expect(result.paymentAction).toBe('RETRY');
  });

  it('does not advertise RETRY when a coupon reservation is no longer valid', async () => {
    const { service, prisma } = createPaymentsService();
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-1',
      userId: 'buyer-1',
      orderNumber: 'CM-1',
      status: OrderStatus.pending,
      total: 100,
      paidAt: null,
      deletedAt: null,
      items: [{ id: 'item-1', couponId: 'coupon-1' }],
      couponRedemptions: [],
      payments: [
        {
          id: 'payment-1',
          orderId: 'order-1',
          amount: 100,
          method: PaymentMethod.payos,
          status: PaymentStatus.failed,
        },
      ],
    });

    await expect(
      service.getOrderPaymentStatus('buyer-1', RoleName.user, 'order-1'),
    ).resolves.toMatchObject({ paymentAction: 'NONE' });
    expect(prisma.order.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          items: expect.any(Object),
          couponRedemptions: expect.any(Object),
        }),
      }),
    );
  });

  it('never moves a refunded order back to paid from a late provider callback', async () => {
    const { service, prisma, tx } = createPaymentsService();
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      orderId: 'order-1',
      method: PaymentMethod.payos,
      amount: 100,
      orderCode: 123,
      providerTransactionId: 'link-1',
      order: {
        id: 'order-1',
        status: OrderStatus.refunded,
        userId: 'buyer-1',
        items: [],
      },
    });
    tx.order.findUniqueOrThrow.mockResolvedValue({ status: OrderStatus.refunded });
    tx.payment.update.mockResolvedValue({});
    tx.order.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      (service as any).finalizePayosPayment('payment-1', {
        orderCode: 123,
        amount: 100,
        code: '00',
        reference: 'reference-1',
        paymentLinkId: 'link-1',
      }),
    ).resolves.toBeUndefined();
    expect(tx.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'order-1',
          status: { in: [OrderStatus.pending, OrderStatus.cancelled] },
        },
      }),
    );
  });

  it('passes the already-loaded order items into PayOS finalization ledger work', async () => {
    const { service, prisma, tx, walletService } = createPaymentsService();
    const orderItems = [
      {
        id: 'item-1',
        sellerId: 'seller-1',
        productId: 'product-1',
        quantity: 1,
        totalPrice: 100,
        productTitle: 'Product',
        seller: { userId: 'seller-user-1' },
      },
    ];
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      orderId: 'order-1',
      method: PaymentMethod.payos,
      amount: 100,
      orderCode: 123,
      providerTransactionId: 'link-1',
      order: {
        id: 'order-1',
        userId: 'buyer-1',
        orderNumber: 'CM-1',
        status: OrderStatus.pending,
        items: orderItems,
      },
    });
    tx.order.findUniqueOrThrow.mockResolvedValue({ status: OrderStatus.pending });
    tx.payment.update.mockResolvedValue({});
    tx.order.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      (service as any).finalizePayosPayment('payment-1', {
        orderCode: 123,
        amount: 100,
        code: '00',
        reference: 'reference-1',
        paymentLinkId: 'link-1',
      }),
    ).resolves.toBeUndefined();

    expect(walletService.recordPayosSale).toHaveBeenCalledWith(
      tx,
      'payment-1',
      'order-1',
      expect.objectContaining({ source: 'payos_webhook' }),
      orderItems,
    );
    expect(tx.payment.findUnique).not.toHaveBeenCalled();
  });
});
