import { BadRequestException } from '@nestjs/common';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RoleName,
} from '@prisma/client';
import { OrdersService } from '../../src/orders/orders.service';
import { PaymentsService } from '../../src/payments/payments.service';

function createPaymentsService(
  options: { notifications?: boolean; ranking?: boolean } = {},
) {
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
    cartItem: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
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
    createPaymentLink: jest.fn(),
    getPaymentLink: jest.fn(),
    verifyWebhook: jest.fn(),
  };
  const couponsService = {
    expireReservations: jest.fn().mockResolvedValue(undefined),
    releaseOrderRedemptions: jest.fn(),
    reconcilePaidOrderRedemptions: jest.fn().mockResolvedValue([]),
  };
  const walletService = {
    preparePayosSale: jest
      .fn()
      .mockResolvedValue([{ id: 'wallet-1', sellerId: 'seller-1' }]),
    recordPayosSale: jest.fn().mockResolvedValue({}),
  };
  const userNotificationService = options.notifications
    ? {
        notifyOrderPaid: jest.fn().mockResolvedValue([]),
        emitRealtime: jest.fn(),
      }
    : undefined;
  const sellerRankingService = options.ranking
    ? { invalidateCache: jest.fn() }
    : undefined;
  const service = new PaymentsService(
    prisma as never,
    payosService as never,
    walletService as never,
    {} as never,
    couponsService as never,
    {} as never,
    userNotificationService as never,
    sellerRankingService as never,
  );
  return {
    service,
    prisma,
    payosService,
    couponsService,
    walletService,
    userNotificationService,
    sellerRankingService,
    tx,
  };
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

function configurePendingFinalization(
  harness: ReturnType<typeof createPaymentsService>,
) {
  const { prisma, tx } = harness;
  prisma.payment.findUnique.mockResolvedValue({
    id: 'payment-1',
    orderId: 'order-1',
    method: PaymentMethod.payos,
    status: PaymentStatus.pending,
    amount: 100,
    orderCode: 123,
    order: {
      id: 'order-1',
      userId: 'buyer-1',
      orderNumber: 'CM-1',
      status: OrderStatus.pending,
      createdAt: new Date('2026-09-20T01:00:00.000Z'),
      items: [
        {
          id: 'item-1',
          sellerId: 'seller-1',
          productId: 'product-1',
          quantity: 1,
          totalPrice: 100,
          productTitle: 'Product',
          seller: { userId: 'seller-user-1' },
        },
      ],
    },
  });
  tx.$queryRaw.mockResolvedValue([
    {
      orderStatus: OrderStatus.pending,
      paymentStatus: PaymentStatus.pending,
    },
  ]);
  tx.order.updateMany.mockResolvedValue({ count: 1 });
}

const confirmation = {
  orderCode: 123,
  amount: 100,
  code: '00',
};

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
    payosService.getPaymentLink.mockResolvedValue(
      providerPayment({ amount: 99 }),
    );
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

  it('keeps PAID with a wrong amount pending for review and blocks another payment', async () => {
    const { service, prisma, payosService } = createPaymentsService();
    payosService.getPaymentLink.mockResolvedValue(
      providerPayment({ amountPaid: 90, amountRemaining: 10 }),
    );
    prisma.payment.findFirst.mockResolvedValue(pendingPayment());
    prisma.payment.findUnique.mockResolvedValue({
      providerData: null,
      status: PaymentStatus.pending,
    });
    jest.spyOn(service, 'getOrderPaymentStatus').mockResolvedValueOnce({
      status: OrderStatus.pending,
    } as never);

    await expect(
      service.reconcilePayosPayment('buyer-1', RoleName.user, 'order-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'payment-1', status: PaymentStatus.pending },
        data: expect.objectContaining({
          failedReason: expect.stringContaining('manual review'),
          providerData: expect.objectContaining({
            status: 'PAID',
            amountPaid: 90,
            reconciliationState: 'amount_mismatch',
          }),
        }),
      }),
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('does not call PayOS again after a successful webhook/reconcile transition', async () => {
    const { service, prisma, payosService } = createPaymentsService();
    const paid = { status: OrderStatus.paid, paymentAction: 'NONE' };
    jest
      .spyOn(service, 'getOrderPaymentStatus')
      .mockResolvedValue(paid as never);

    await expect(
      service.reconcilePayosPayment('buyer-1', RoleName.user, 'order-1'),
    ).resolves.toBe(paid);
    expect(prisma.payment.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          orderId: 'order-1',
          method: PaymentMethod.payos,
          status: PaymentStatus.success,
        },
      }),
    );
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

    await expect(
      service.handlePayosWebhook({ data: webhookData }),
    ).resolves.toEqual({
      success: true,
    });
    expect(finalizePayosPayment).toHaveBeenCalledWith(payment.id, webhookData);
  });

  it('does not advertise RETRY after PayOS reports a paid amount mismatch', () => {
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
          providerData: {
            status: 'PAID',
            reconciliationState: 'amount_mismatch',
          },
        },
      ],
      couponRedemptions: [],
    });

    expect(result.paymentAction).toBe('NONE');
  });

  it('blocks a new payment while an externally paid attempt awaits review', async () => {
    const { service, prisma, payosService } = createPaymentsService();
    const order = {
      id: 'order-1',
      userId: 'buyer-1',
      orderNumber: 'CM-1',
      status: OrderStatus.pending,
      total: 100,
      paidAt: null,
      deletedAt: null,
      items: [],
      couponRedemptions: [],
      payments: [
        {
          ...pendingPayment(),
          providerData: {
            status: 'PAID',
            reconciliationState: 'amount_mismatch',
          },
        },
      ],
    };
    prisma.order.findUnique.mockResolvedValue(order);

    await expect(
      service.getOrderPaymentStatus('buyer-1', RoleName.user, 'order-1'),
    ).resolves.toMatchObject({
      paymentAction: 'NONE',
      payment: {
        providerStatus: 'PAID',
        requiresManualReview: true,
      },
    });
    await expect(
      service.createPayosPayment('buyer-1', { orderId: 'order-1' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'PAYMENT_REVIEW_REQUIRED' }),
    });
    expect(payosService.createPaymentLink).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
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
      status: PaymentStatus.success,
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
    tx.$queryRaw.mockResolvedValue([
      {
        orderStatus: OrderStatus.refunded,
        paymentStatus: PaymentStatus.success,
      },
    ]);

    await expect(
      (service as any).finalizePayosPayment('payment-1', {
        orderCode: 123,
        amount: 100,
        code: '00',
        reference: 'reference-1',
        paymentLinkId: 'link-1',
      }),
    ).resolves.toBeUndefined();
    expect(tx.order.updateMany).not.toHaveBeenCalled();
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
    tx.$queryRaw.mockResolvedValue([
      {
        orderStatus: OrderStatus.pending,
        paymentStatus: PaymentStatus.pending,
      },
    ]);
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
      expect.objectContaining({
        inspectRiskState: false,
        preparedWallets: [{ id: 'wallet-1', sellerId: 'seller-1' }],
      }),
    );
    expect(tx.payment.findUnique).not.toHaveBeenCalled();
  });

  it('runs scoped cart cleanup and notification only after the financial transaction commits', async () => {
    const { service, prisma, tx, userNotificationService } =
      createPaymentsService({ notifications: true });
    const createdAt = new Date('2026-09-20T01:00:00.000Z');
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
      status: PaymentStatus.pending,
      amount: 100,
      orderCode: 123,
      order: {
        id: 'order-1',
        userId: 'buyer-1',
        orderNumber: 'CM-1',
        status: OrderStatus.pending,
        createdAt,
        items: orderItems,
      },
    });
    tx.$queryRaw.mockResolvedValue([
      {
        orderStatus: OrderStatus.pending,
        paymentStatus: PaymentStatus.pending,
      },
    ]);
    tx.order.updateMany.mockResolvedValue({ count: 1 });

    await (service as any).finalizePayosPayment('payment-1', {
      orderCode: 123,
      amount: 100,
      code: '00',
    });

    expect(tx.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(prisma.cartItem.deleteMany).toHaveBeenCalledWith({
      where: {
        cart: { userId: 'buyer-1' },
        productId: { in: ['product-1'] },
        createdAt: { lte: createdAt },
      },
    });
    expect(userNotificationService?.notifyOrderPaid).toHaveBeenCalledWith(
      'order-1',
      prisma,
      expect.any(Object),
    );
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 2000,
      timeout: 5000,
    });
  });

  it('keeps a committed payment successful when post-commit work fails', async () => {
    const { service, prisma, tx, walletService, userNotificationService } =
      createPaymentsService({ notifications: true });
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      orderId: 'order-1',
      method: PaymentMethod.payos,
      status: PaymentStatus.pending,
      amount: 100,
      orderCode: 123,
      order: {
        id: 'order-1',
        userId: 'buyer-1',
        orderNumber: 'CM-1',
        status: OrderStatus.pending,
        createdAt: new Date(),
        items: [
          {
            id: 'item-1',
            sellerId: 'seller-1',
            productId: 'product-1',
            quantity: 1,
            totalPrice: 100,
            productTitle: 'Product',
            seller: { userId: 'seller-user-1' },
          },
        ],
      },
    });
    tx.$queryRaw.mockResolvedValue([
      {
        orderStatus: OrderStatus.pending,
        paymentStatus: PaymentStatus.pending,
      },
    ]);
    tx.order.updateMany.mockResolvedValue({ count: 1 });
    prisma.cartItem.deleteMany.mockRejectedValue(new Error('db unavailable'));
    userNotificationService?.notifyOrderPaid.mockRejectedValue(
      new Error('notification unavailable'),
    );

    await expect(
      (service as any).finalizePayosPayment('payment-1', {
        orderCode: 123,
        amount: 100,
        code: '00',
      }),
    ).resolves.toBeUndefined();
    expect(walletService.recordPayosSale).toHaveBeenCalledTimes(1);
    expect(tx.order.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.payment.updateMany).toHaveBeenCalledTimes(1);
  });

  it('does not run post-commit work when the financial transaction fails', async () => {
    const { service, prisma, tx, walletService, userNotificationService } =
      createPaymentsService({ notifications: true });
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      orderId: 'order-1',
      method: PaymentMethod.payos,
      status: PaymentStatus.pending,
      amount: 100,
      orderCode: 123,
      order: {
        id: 'order-1',
        userId: 'buyer-1',
        orderNumber: 'CM-1',
        status: OrderStatus.pending,
        createdAt: new Date(),
        items: [
          {
            id: 'item-1',
            sellerId: 'seller-1',
            productId: 'product-1',
            quantity: 1,
            totalPrice: 100,
            productTitle: 'Product',
            seller: { userId: 'seller-user-1' },
          },
        ],
      },
    });
    tx.$queryRaw.mockResolvedValue([
      {
        orderStatus: OrderStatus.pending,
        paymentStatus: PaymentStatus.pending,
      },
    ]);
    tx.order.updateMany.mockResolvedValue({ count: 1 });
    walletService.recordPayosSale.mockRejectedValue(
      new Error('injected failure'),
    );

    await expect(
      (service as any).finalizePayosPayment('payment-1', {
        orderCode: 123,
        amount: 100,
        code: '00',
      }),
    ).rejects.toThrow('injected failure');
    expect(prisma.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(userNotificationService?.notifyOrderPaid).not.toHaveBeenCalled();
  });

  it.each([
    {
      boundary: 'after lock',
      inject: (harness: ReturnType<typeof createPaymentsService>) =>
        harness.tx.order.updateMany.mockRejectedValueOnce(
          new Error('injected after lock'),
        ),
    },
    {
      boundary: 'after order finalization',
      inject: (harness: ReturnType<typeof createPaymentsService>) =>
        harness.tx.payment.updateMany.mockRejectedValueOnce(
          new Error('injected after order finalization'),
        ),
    },
    {
      boundary: 'after coupon',
      inject: (harness: ReturnType<typeof createPaymentsService>) =>
        harness.tx.$executeRaw.mockRejectedValueOnce(
          new Error('injected after coupon'),
        ),
    },
    {
      boundary: 'during ledger',
      inject: (harness: ReturnType<typeof createPaymentsService>) =>
        harness.walletService.recordPayosSale.mockRejectedValueOnce(
          new Error('injected during ledger'),
        ),
    },
  ])(
    'propagates a failure $boundary and never starts post-commit work',
    async ({ inject }) => {
      const harness = createPaymentsService({ notifications: true });
      configurePendingFinalization(harness);
      inject(harness);

      await expect(
        (harness.service as any).finalizePayosPayment(
          'payment-1',
          confirmation,
        ),
      ).rejects.toThrow('injected');
      expect(harness.prisma.cartItem.deleteMany).not.toHaveBeenCalled();
      expect(
        harness.userNotificationService?.notifyOrderPaid,
      ).not.toHaveBeenCalled();
    },
  );

  it('treats a commit failure as financial failure and does not run post-commit work', async () => {
    const harness = createPaymentsService({ notifications: true });
    configurePendingFinalization(harness);
    harness.prisma.$transaction.mockImplementationOnce(
      async (work: (client: typeof harness.tx) => Promise<unknown>) => {
        await work(harness.tx);
        throw new Error('injected before commit acknowledgement');
      },
    );

    await expect(
      (harness.service as any).finalizePayosPayment(
        'payment-1',
        confirmation,
      ),
    ).rejects.toThrow('injected before commit acknowledgement');
    expect(harness.walletService.recordPayosSale).toHaveBeenCalledTimes(1);
    expect(harness.prisma.cartItem.deleteMany).not.toHaveBeenCalled();
    expect(
      harness.userNotificationService?.notifyOrderPaid,
    ).not.toHaveBeenCalled();
  });

  it.each([
    {
      boundary: 'cart cleanup',
      inject: (harness: ReturnType<typeof createPaymentsService>) =>
        harness.prisma.cartItem.deleteMany.mockRejectedValueOnce(
          new Error('injected cart cleanup failure'),
        ),
    },
    {
      boundary: 'notification and email enqueue',
      inject: (harness: ReturnType<typeof createPaymentsService>) =>
        harness.userNotificationService?.notifyOrderPaid.mockRejectedValueOnce(
          new Error('injected notification failure'),
        ),
    },
  ])(
    'keeps the committed financial result successful during $boundary failure',
    async ({ inject }) => {
      const harness = createPaymentsService({ notifications: true });
      configurePendingFinalization(harness);
      inject(harness);

      await expect(
        (harness.service as any).finalizePayosPayment(
          'payment-1',
          confirmation,
        ),
      ).resolves.toBeUndefined();
      expect(harness.tx.order.updateMany).toHaveBeenCalledTimes(1);
      expect(harness.tx.payment.updateMany).toHaveBeenCalledTimes(1);
      expect(harness.walletService.recordPayosSale).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps payment successful when ranking cache invalidation fails', async () => {
    const harness = createPaymentsService({ notifications: true, ranking: true });
    configurePendingFinalization(harness);
    harness.sellerRankingService?.invalidateCache.mockImplementationOnce(() => {
      throw new Error('injected cache invalidation failure');
    });

    await expect(
      (harness.service as any).finalizePayosPayment(
        'payment-1',
        confirmation,
      ),
    ).resolves.toBeUndefined();
    expect(harness.prisma.cartItem.deleteMany).toHaveBeenCalledTimes(1);
    expect(
      harness.userNotificationService?.notifyOrderPaid,
    ).toHaveBeenCalledTimes(1);
    expect(harness.tx.payment.updateMany).toHaveBeenCalledTimes(1);
  });

  it('retries post-commit work without repeating finance after a crash before cleanup', async () => {
    const harness = createPaymentsService({ notifications: true });
    configurePendingFinalization(harness);
    harness.tx.$queryRaw
      .mockResolvedValueOnce([
        {
          orderStatus: OrderStatus.pending,
          paymentStatus: PaymentStatus.pending,
        },
      ])
      .mockResolvedValueOnce([
        {
          orderStatus: OrderStatus.paid,
          paymentStatus: PaymentStatus.success,
        },
      ]);
    const runPostCommit = jest
      .spyOn(harness.service as any, 'runPayosPostCommit')
      .mockRejectedValueOnce(new Error('injected crash before cart cleanup'))
      .mockResolvedValueOnce(undefined);

    await expect(
      (harness.service as any).finalizePayosPayment(
        'payment-1',
        confirmation,
      ),
    ).rejects.toThrow('injected crash before cart cleanup');
    await expect(
      (harness.service as any).finalizePayosPayment(
        'payment-1',
        confirmation,
      ),
    ).resolves.toBeUndefined();

    expect(runPostCommit).toHaveBeenCalledTimes(2);
    expect(harness.tx.order.updateMany).toHaveBeenCalledTimes(1);
    expect(harness.tx.payment.updateMany).toHaveBeenCalledTimes(1);
    expect(harness.walletService.recordPayosSale).toHaveBeenCalledTimes(1);
  });

  it('applies the financial effect once for 10 concurrent identical finalizations', async () => {
    const { service, prisma, tx, walletService } = createPaymentsService();
    const paymentSnapshot = {
      id: 'payment-1',
      orderId: 'order-1',
      method: PaymentMethod.payos,
      status: PaymentStatus.pending,
      amount: 100,
      orderCode: 123,
      order: {
        id: 'order-1',
        userId: 'buyer-1',
        orderNumber: 'CM-1',
        status: OrderStatus.pending,
        createdAt: new Date(),
        items: [
          {
            id: 'item-1',
            sellerId: 'seller-1',
            productId: 'product-1',
            quantity: 1,
            totalPrice: 100,
            productTitle: 'Product',
            seller: { userId: 'seller-user-1' },
          },
        ],
      },
    };
    prisma.payment.findUnique.mockResolvedValue(paymentSnapshot);
    let orderStatus: OrderStatus = OrderStatus.pending;
    let paymentStatus: PaymentStatus = PaymentStatus.pending;
    tx.$queryRaw.mockImplementation(async () => [
      { orderStatus, paymentStatus },
    ]);
    tx.order.updateMany.mockImplementation(async () => {
      if (orderStatus !== OrderStatus.pending) return { count: 0 };
      orderStatus = OrderStatus.paid;
      return { count: 1 };
    });
    tx.payment.updateMany.mockImplementation(async () => {
      if (paymentStatus === PaymentStatus.success) return { count: 0 };
      paymentStatus = PaymentStatus.success;
      return { count: 1 };
    });
    let transactionQueue = Promise.resolve<unknown>(undefined);
    prisma.$transaction.mockImplementation(
      (work: (client: typeof tx) => Promise<unknown>) => {
        const result = transactionQueue.then(() => work(tx));
        transactionQueue = result.catch(() => undefined);
        return result;
      },
    );

    await Promise.all(
      Array.from({ length: 10 }, () =>
        (service as any).finalizePayosPayment('payment-1', {
          orderCode: 123,
          amount: 100,
          code: '00',
        }),
      ),
    );

    expect(walletService.recordPayosSale).toHaveBeenCalledTimes(1);
    expect(tx.order.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.payment.updateMany).toHaveBeenCalledTimes(1);
    expect(orderStatus).toBe(OrderStatus.paid);
    expect(paymentStatus).toBe(PaymentStatus.success);
  });
});
