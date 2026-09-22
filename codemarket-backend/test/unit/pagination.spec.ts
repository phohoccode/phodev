import { ProductsService } from '../../src/products/products.service';
import { SellerService } from '../../src/seller/seller.service';
import { PaymentsService } from '../../src/payments/payments.service';
import { DisputesService } from '../../src/disputes/disputes.service';
import { CartService } from '../../src/cart/cart.service';
import { OrderQueryDto } from '../../src/orders/dto/order-query.dto';
import { ReviewQueryDto } from '../../src/reviews/dto/review-query.dto';
import { DownloadsService } from '../../src/downloads/downloads.service';
import { ReviewsService } from '../../src/reviews/reviews.service';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { AdminService } from '../../src/admin/admin.service';
import { WalletService } from '../../src/wallet/wallet.service';
import { RefundsService } from '../../src/refunds/refunds.service';
import { ChatService } from '../../src/chat/chat.service';
import { PaymentMethod, PaymentStatus, RoleName } from '@prisma/client';

describe('pagination/scalability regressions', () => {
  it('rejects invalid pagination values and accepts the documented maximum', async () => {
    const invalidOrder = plainToInstance(OrderQueryDto, { page: 0, limit: 101 });
    const invalidReview = plainToInstance(ReviewQueryDto, { page: -1, limit: 0 });
    const [orderErrors, reviewErrors] = await Promise.all([
      validate(invalidOrder),
      validate(invalidReview),
    ]);
    expect(orderErrors).toHaveLength(2);
    expect(reviewErrors).toHaveLength(2);

    const valid = plainToInstance(OrderQueryDto, { page: 2, limit: 100 });
    await expect(validate(valid)).resolves.toHaveLength(0);
  });

  it('filters products in the database and applies page bounds for technology searches', async () => {
    const prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    } as any;
    const service = new ProductsService(prisma, { availabilityError: jest.fn() } as any);

    await service.findAll({ technology: 'Next.js', page: 2, limit: 12 } as any);

    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 12,
      take: 12,
      where: expect.objectContaining({ AND: expect.any(Array) }),
    }));
    expect(prisma.product.count).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ AND: expect.any(Array) }),
    }));
  });

  it('uses a bounded compact projection for quick product search', async () => {
    const prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'product-1',
            title: 'Next Dashboard',
            slug: 'next-dashboard',
            shortDescription: 'A dashboard',
            price: 120_000,
            category: { id: 'category-1', name: 'UI Kits', slug: 'ui-templates' },
            seller: { id: 'seller-1', shopName: 'PHODEV', slug: 'phodev' },
            images: [{ url: '/uploads/next-dashboard.png' }],
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
      },
    } as any;
    const service = new ProductsService(prisma, {} as any);

    const result = await service.findAll({
      q: 'next',
      compact: true,
      page: 1,
      limit: 6,
    } as any);

    const args = prisma.product.findMany.mock.calls[0][0];
    expect(args).toEqual(expect.objectContaining({ skip: 0, take: 6 }));
    expect(args.select).toEqual(
      expect.objectContaining({
        id: true,
        title: true,
        slug: true,
        price: true,
      }),
    );
    expect(args).not.toHaveProperty('include');
    expect(JSON.stringify(args.where)).not.toContain('description');
    expect(result.items[0]).toEqual({
      id: 'product-1',
      title: 'Next Dashboard',
      slug: 'next-dashboard',
      shortDescription: 'A dashboard',
      price: 120_000,
      image: '/uploads/next-dashboard.png',
      category: { id: 'category-1', name: 'UI Kits', slug: 'ui-templates' },
      seller: { id: 'seller-1', shopName: 'PHODEV', slug: 'phodev' },
    });
  });

  it('preserves the legacy downloads/page response while paging SQL product groups', async () => {
    const prisma = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ productId: 'product-2' }])
        .mockResolvedValueOnce([{ total: 51 }]),
      product: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'product-2', title: 'Product', slug: 'product', price: 100,
          category: null, seller: null,
          currentProductFileId: null,
          currentProductFile: null,
          files: [],
          orderItems: [{
            id: 'item-2',
            productFile: null,
            order: { id: 'order-2', orderNumber: 'CM-2', paidAt: new Date() },
          }],
          _count: { files: 0 },
        }]),
      },
    } as any;
    const service = new DownloadsService(prisma, {} as any);

    const result = await service.findPurchasedProductsPage('buyer-1', { page: 2, limit: 20 });

    expect(result).toMatchObject({ total: 51, page: 2, totalPages: 3, hasNext: true });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ files: [] });
    expect(result.items[0]).not.toHaveProperty('versionHistoryTotal');
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('returns bounded current and purchased metadata from downloads/summary/page', async () => {
    const current = {
      id: 'file-current',
      version: '2.0.0',
      changelog: 'Current',
      originalName: 'current.zip',
      fileName: 'stored-current.zip',
      fileExt: '.zip',
      mimeType: 'application/zip',
      size: 10,
      publishedAt: new Date('2026-09-04T00:00:00.000Z'),
      createdAt: new Date('2026-09-04T00:00:00.000Z'),
    };
    const prisma = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ productId: 'product-1' }])
        .mockResolvedValueOnce([{ total: 1 }]),
      product: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'product-1', title: 'Product', slug: 'product', price: 100,
          category: null, seller: null,
          currentProductFileId: current.id,
          currentProductFile: current,
          orderItems: [{
            id: 'item-1',
            productFile: current,
            order: { id: 'order-1', orderNumber: 'CM-1', paidAt: new Date() },
          }],
          _count: { files: 25 },
        }]),
      },
    } as any;
    const service = new DownloadsService(prisma, {} as any);

    const result = await service.findPurchasedProductSummariesPage(
      'buyer-1',
      { page: 1, limit: 20 },
    );

    expect(result.items[0]).toMatchObject({
      files: [expect.objectContaining({ id: current.id, isCurrent: true, isPurchased: true })],
      versionHistoryTotal: 24,
    });
    const select = prisma.product.findMany.mock.calls[0][0].select;
    expect(select).not.toHaveProperty('files');
  });

  it('paginates public reviews with matching count and deterministic ordering', async () => {
    const prisma = {
      review: {
        findMany: jest.fn().mockResolvedValue([{ id: 'review-21', rating: 5, content: 'Great', createdAt: new Date(), user: { id: 'user-1' } }]),
        count: jest.fn().mockResolvedValue(21),
      },
    } as any;
    const service = new ReviewsService(prisma);

    const result = await service.listPage('product-1', { page: 2, limit: 20 });

    expect(result).toMatchObject({ total: 21, page: 2, totalPages: 2, hasPrev: true, hasNext: false });
    expect(prisma.review.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }));
  });

  it('loads one seller order directly instead of enumerating seller history', async () => {
    const order = {
      id: 'order-1',
      orderNumber: 'CM-1',
      status: 'paid',
      createdAt: new Date(),
      paidAt: new Date(),
      user: { id: 'user-1', email: 'buyer@example.com', fullName: 'Buyer' },
      items: [{
        id: 'item-1', productId: 'product-1', productTitle: 'Product', productSlug: 'product',
        quantity: 1, unitPrice: 100, totalPrice: 100, discountAmount: 0, couponCode: null,
      }],
    };
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      order: { findFirst: jest.fn().mockResolvedValue(order), findMany: jest.fn() },
    } as any;
    const service = new SellerService(prisma, {} as any, {} as any, {} as any);

    const result = await service.getOrder('user-1', 'seller' as any, 'order-1');

    expect(result.id).toBe('order-1');
    expect(prisma.order.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'order-1', items: { some: { sellerId: 'seller-1' } } }),
    }));
    expect(prisma.order.findMany).not.toHaveBeenCalled();
  });

  it('returns seller-scoped order detail with authoritative ledger and snapshot fields', async () => {
    const order = {
      id: 'order-1',
      orderNumber: 'CM-1',
      status: 'paid',
      createdAt: new Date('2026-01-01T10:00:00Z'),
      paidAt: new Date('2026-01-01T10:05:00Z'),
      user: { id: 'buyer-1', email: 'buyer@example.com', fullName: 'Buyer' },
      items: [{
        id: 'item-1', productId: 'product-1', productTitle: 'Product', productSlug: 'product',
        quantity: 1, unitPrice: 100, totalPrice: 100, discountAmount: 0,
        productFile: { id: 'file-1', version: '1.0.0', publishedAt: new Date('2026-01-01T09:00:00Z') },
        product: { currentProductFile: { id: 'file-2', version: '1.1.0', publishedAt: new Date('2026-01-02T09:00:00Z') } },
        refunds: [],
      }],
      sellerTransactions: [{
        id: 'tx-1', orderItemId: 'item-1', type: 'sale', status: 'held',
        grossAmount: 100, platformFee: 10, platformFeeRate: 10, netAmount: 90,
        availableAt: new Date('2026-01-08T10:00:00Z'), releasedAt: null,
        createdAt: new Date('2026-01-01T10:05:00Z'),
      }],
      disputes: [],
    };
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      order: { findFirst: jest.fn().mockResolvedValue(order), findMany: jest.fn() },
    } as any;
    const service = new SellerService(prisma, {} as any, {} as any, {} as any);

    const result = await service.getOrder('seller-user', 'seller' as any, 'order-1');

    expect(result.items[0]).toMatchObject({
      purchasedVersion: { version: '1.0.0' },
      currentVersion: { version: '1.1.0' },
    });
    expect(result.sellerFinance).toMatchObject({ grossAmount: 100, platformFee: 10, netAmount: 90, status: 'held' });
    expect(result.timeline).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'order_created' }),
      expect.objectContaining({ key: 'order_paid' }),
      expect.objectContaining({ key: 'transaction_sale' }),
    ]));
    expect(prisma.order.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({
        items: expect.objectContaining({ where: { sellerId: 'seller-1' } }),
        sellerTransactions: expect.objectContaining({ where: { sellerId: 'seller-1' } }),
        disputes: expect.objectContaining({ where: { sellerId: 'seller-1' } }),
      }),
    }));
  });

  it('pages seller products without hiding non-public product states', async () => {
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      product: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'product-21', title: 'Draft', slug: 'draft', shortDescription: '', description: '',
          price: 100, status: 'pending', averageRating: 0, reviewCount: 0, salesCount: 0,
          createdAt: new Date(), category: null, images: [], files: [], technologies: [], seller: null,
        }]),
        count: jest.fn().mockResolvedValue(21),
      },
    } as any;
    const service = new SellerService(prisma, {} as any, {} as any, {} as any);

    const result = await service.listProductsPage('seller-user', RoleName.seller, { page: 2, limit: 20 });

    expect(result).toMatchObject({ total: 21, page: 2, totalPages: 2, hasPrev: true });
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20, where: { sellerId: 'seller-1', deletedAt: null } }));
  });

  it('pages seller orders with seller-scoped order items', async () => {
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      order: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'order-21', orderNumber: 'CM-21', status: 'paid', createdAt: new Date(), paidAt: new Date(),
          total: 100, user: { id: 'buyer-1', email: 'buyer@example.com', fullName: 'Buyer' },
          items: [{ id: 'item-21', productId: 'product-1', productTitle: 'Product', productSlug: 'product', quantity: 1, unitPrice: 100, totalPrice: 100, discountAmount: 0, couponCode: null, product: { id: 'product-1', title: 'Product', slug: 'product' } }],
        }]),
        count: jest.fn().mockResolvedValue(21),
      },
    } as any;
    const service = new SellerService(prisma, {} as any, {} as any, {} as any);

    const result = await service.listOrdersPage('seller-user', RoleName.seller, { page: 2, limit: 20 });

    expect(result).toMatchObject({ total: 21, page: 2, totalPages: 2, hasPrev: true });
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }));
  });

  it('paginates payment attempts with an ownership check and deterministic ordering', async () => {
    const prisma = {
      order: { findUnique: jest.fn().mockResolvedValue({ userId: 'buyer-1' }) },
      payment: {
        findMany: jest.fn().mockResolvedValue([{
          id: 'payment-1', orderId: 'order-1', userId: 'buyer-1', amount: 100,
          method: PaymentMethod.payos, status: PaymentStatus.failed, createdAt: new Date(),
        }]),
        count: jest.fn().mockResolvedValue(21),
      },
    } as any;
    const service = new PaymentsService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);

    const result = await service.findByOrderPage('buyer-1', RoleName.user, 'order-1', { page: 2, limit: 20 });

    expect(result).toMatchObject({ total: 21, page: 2, limit: 20, totalPages: 2, hasNext: false, hasPrev: true });
    expect(prisma.payment.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }));
  });

  it('calculates seller revenue through aggregate/grouping queries', async () => {
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      orderItem: {
        groupBy: jest.fn().mockResolvedValue([{ productId: 'product-1', _sum: { totalPrice: 300, quantity: 3 } }]),
        findMany: jest.fn().mockResolvedValue([{ productId: 'product-1', productTitle: 'Snapshot', productSlug: 'snapshot' }]),
      },
      product: { findMany: jest.fn().mockResolvedValue([{ id: 'product-1', title: 'Live', slug: 'live' }]) },
      productImage: { findMany: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn()
        .mockResolvedValueOnce([{ totalRevenue: '300', totalSales: '3', orderItemCount: 2, followerCount: 7 }])
        .mockResolvedValueOnce([{ month: '2026-01', revenue: '300' }]),
    } as any;
    const service = new SellerService(prisma, {} as any, {} as any, {} as any);

    await expect(service.getRevenue('seller-user', RoleName.seller)).resolves.toMatchObject({
      totalRevenue: 300,
      totalSales: 3,
      orderItemCount: 2,
      followerCount: 7,
      monthlyRevenue: [{ month: '2026-01', revenue: 300 }],
      topProducts: [{ productId: 'product-1', title: 'Snapshot', revenue: 300 }],
    });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    expect(prisma.orderItem.groupBy).toHaveBeenCalled();
  });

  it('calculates admin report totals without materializing all paid orders', async () => {
    const prisma = {
      user: { count: jest.fn().mockResolvedValue(10) },
      sellerProfile: { count: jest.fn().mockResolvedValue(2) },
      product: {
        count: jest.fn().mockResolvedValue(8),
        findMany: jest.fn().mockResolvedValue([{
          id: 'product-1',
          title: 'Product',
          slug: 'product',
          salesCount: 5,
          status: 'approved',
          images: [{ url: '/product.png' }],
          seller: { id: 'seller-1', shopName: 'PHOHOCCODE', slug: 'phohoccode' },
        }]),
      },
      order: { count: jest.fn().mockResolvedValue(12), aggregate: jest.fn().mockResolvedValue({ _sum: { total: 900 } }) },
      $queryRaw: jest.fn().mockResolvedValue([{ month: '2026-01', revenue: '900' }]),
    } as any;
    const service = new AdminService(prisma, {} as any, {} as any, undefined, undefined);

    await expect(service.reports()).resolves.toMatchObject({
      users: 10,
      sellers: 2,
      products: 8,
      orders: 12,
      totalRevenue: 900,
      topProducts: [{
        id: 'product-1',
        thumbnail: '/product.png',
        seller: { id: 'seller-1', shopName: 'PHOHOCCODE', slug: 'phohoccode' },
      }],
      monthlyRevenue: [{ month: '2026-01', revenue: 900 }],
    });
    expect(prisma.order.aggregate).toHaveBeenCalled();
    expect(prisma.order.findMany).toBeUndefined();
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ salesCount: 'desc' }, { id: 'desc' }],
      take: 5,
      select: expect.objectContaining({
        images: expect.objectContaining({ take: 1, select: { url: true } }),
        seller: { select: { id: true, shopName: true, slug: true } },
      }),
    }));
  });

  it('ranks seller revenue products deterministically and selects thumbnails only', async () => {
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      orderItem: {
        groupBy: jest.fn().mockResolvedValue([
          { productId: 'product-b', _sum: { totalPrice: 100, quantity: 2 } },
          { productId: 'product-c', _sum: { totalPrice: 100, quantity: 2 } },
          { productId: 'product-a', _sum: { totalPrice: 100, quantity: 1 } },
        ]),
        findMany: jest.fn().mockResolvedValue([
          { productId: 'product-a', productTitle: 'Same name', productSlug: 'same-name-a' },
          { productId: 'product-b', productTitle: 'Same name', productSlug: 'same-name-b' },
          { productId: 'product-c', productTitle: 'Same name', productSlug: 'same-name-c' },
        ]),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'product-a', title: 'Same name', slug: 'same-name-a', status: 'approved', deletedAt: null },
          { id: 'product-b', title: 'Same name', slug: 'same-name-b', status: 'hidden', deletedAt: null },
          { id: 'product-c', title: 'Same name', slug: 'same-name-c', status: 'approved', deletedAt: null },
        ]),
      },
      productImage: {
        findMany: jest.fn().mockResolvedValue([
          { productId: 'product-a', url: '/a.png' },
          { productId: 'product-b', url: '/b.png' },
        ]),
      },
      $queryRaw: jest.fn()
        .mockResolvedValueOnce([{ totalRevenue: '300', totalSales: '5', orderItemCount: 3, followerCount: 3 }])
        .mockResolvedValueOnce([]),
    } as any;
    const service = new SellerService(prisma, {} as any, {} as any, {} as any);

    const result = await service.getRevenue('seller-user', RoleName.seller);

    expect(result.topProducts).toMatchObject([
      { productId: 'product-b', sales: 2, revenue: 100, thumbnail: '/b.png', isAvailable: true },
      { productId: 'product-c', sales: 2, revenue: 100, thumbnail: null, isAvailable: true },
      { productId: 'product-a', sales: 1, revenue: 100, thumbnail: '/a.png', isAvailable: true },
    ]);
    expect(prisma.orderItem.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [
        { _sum: { totalPrice: 'desc' } },
        { _sum: { quantity: 'desc' } },
        { productId: 'asc' },
      ],
      take: 5,
    }));
    expect(prisma.productImage.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: { productId: true, url: true },
    }));
  });

  it('keeps seller wallet and payout history on bounded page queries', async () => {
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      sellerTransaction: {
        findMany: jest.fn().mockResolvedValue([{ id: 'transaction-21', grossAmount: 100, platformFee: 10, platformFeeRate: 0.1, netAmount: 90, product: null, order: null, orderItem: null }]),
        count: jest.fn().mockResolvedValue(21),
      },
      payoutRequest: {
        findMany: jest.fn().mockResolvedValue([{ id: 'payout-21', amount: 100, wallet: null }]),
        count: jest.fn().mockResolvedValue(21),
      },
    } as any;
    const service = new WalletService(prisma, {} as any, {} as any, {} as any);

    const transactions = await service.getSellerTransactions('seller-user', { page: 2, limit: 20 });
    const payouts = await service.listSellerPayouts('seller-user', { page: 2, limit: 20 });

    expect(transactions).toMatchObject({ total: 21, page: 2, totalPages: 2 });
    expect(payouts).toMatchObject({ total: 21, page: 2, totalPages: 2 });
    expect(prisma.sellerTransaction.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20 }));
    expect(prisma.payoutRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20 }));
  });

  it('aggregates sale wallet deltas by seller while preserving one ledger row per item', async () => {
    const tx = {
      sellerWallet: {
        createMany: jest.fn(),
        findMany: jest.fn().mockResolvedValue([
          { id: 'wallet-1', sellerId: 'seller-1' },
          { id: 'wallet-2', sellerId: 'seller-2' },
        ]),
        update: jest.fn(),
      },
      dispute: { findMany: jest.fn().mockResolvedValue([]) },
      refund: { findMany: jest.fn().mockResolvedValue([]) },
      sellerTransaction: {
        createMany: jest.fn().mockResolvedValue({ count: 3 }),
        findMany: jest.fn().mockImplementation(({ where }: any) =>
          where.id.in.map((id: string) => ({ id })),
        ),
      },
      auditLog: { createMany: jest.fn() },
    } as any;
    const service = new WalletService({} as any, {} as any, {} as any, {} as any);
    const items = [
      { id: 'item-1', sellerId: 'seller-1', productId: 'product-1', totalPrice: 100 },
      { id: 'item-2', sellerId: 'seller-1', productId: 'product-2', totalPrice: 200 },
      { id: 'item-3', sellerId: 'seller-2', productId: 'product-3', totalPrice: 300 },
    ];

    await service.recordPayosSale(tx, 'payment-1', 'order-1', undefined, items);

    expect(tx.sellerTransaction.createMany).toHaveBeenCalledTimes(1);
    expect(tx.sellerTransaction.createMany.mock.calls[0][0].data).toHaveLength(3);
    expect(tx.sellerWallet.update).toHaveBeenCalledTimes(2);
  });

  it('batches late-payment refund creation and audit intents per order', async () => {
    let candidates: any[] = [];
    const tx = {
      refund: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'refund-existing', orderItemId: 'item-1' }])
          .mockImplementationOnce(async () => [
            { id: 'refund-existing', orderItemId: 'item-1' },
            ...candidates.map((item) => ({
              ...item,
              amount: item.amount,
              sellerAmount: 0,
              platformFee: 0,
            })),
          ]),
        createMany: jest.fn().mockImplementation(async ({ data }: any) => {
          candidates = data;
          return { count: data.length };
        }),
      },
      auditLog: { createMany: jest.fn() },
    } as any;
    const service = new RefundsService({} as any, {} as any, undefined);
    const order = {
      id: 'order-1',
      userId: 'buyer-1',
      items: [
        { id: 'item-1', sellerId: 'seller-1', totalPrice: 100 },
        { id: 'item-2', sellerId: 'seller-1', totalPrice: 200 },
        { id: 'item-3', sellerId: 'seller-2', totalPrice: 300 },
      ],
    };

    const result = await service.createLatePaymentRefunds(tx, order, 'payment-1');

    expect(tx.refund.findMany).toHaveBeenCalledTimes(2);
    expect(tx.refund.createMany).toHaveBeenCalledTimes(1);
    expect(tx.refund.createMany.mock.calls[0][0].data).toHaveLength(2);
    expect(tx.auditLog.createMany).toHaveBeenCalledTimes(1);
    expect(result).toEqual(['refund-existing', candidates[0].id, candidates[1].id]);
  });

  it('bounds dispute detail comments and exposes a paginated continuation', async () => {
    const prisma = {
      dispute: { findUnique: jest.fn().mockResolvedValue({ buyerId: 'buyer-1', sellerId: 'seller-1' }) },
      disputeComment: {
        findMany: jest.fn().mockResolvedValue([{ id: 'comment-1', message: 'hello', authorRole: 'buyer', createdAt: new Date(), attachments: null, author: { fullName: 'Buyer' } }]),
        count: jest.fn().mockResolvedValue(21),
      },
      sellerProfile: { findUnique: jest.fn() },
    } as any;
    const service = new DisputesService(prisma, {} as any, {} as any, {} as any);

    const result = await service.listCommentsPage('buyer-1', RoleName.user, 'dispute-1', { page: 2, limit: 20 });

    expect(result).toMatchObject({ total: 21, page: 2, totalPages: 2, hasPrev: true });
    expect(prisma.disputeComment.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }));
  });

  it('rejects adding a cart item once the explicit business maximum is reached', async () => {
    const tx = {
      $queryRaw: jest.fn(),
      cartItem: { count: jest.fn().mockResolvedValue(50), create: jest.fn() },
    };
    const prisma = {
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product-1', price: 100, seller: { userId: 'seller-1' } }) },
      cart: { findUnique: jest.fn().mockResolvedValue({ id: 'cart-1', userId: 'buyer-1', items: [] }) },
      cartItem: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(async (work: (value: typeof tx) => unknown) => work(tx)),
    } as any;
    const service = new CartService(prisma, { expireReservations: jest.fn() } as any);

    await expect(service.addItem('buyer-1', { productId: 'product-1' })).rejects.toThrow('tối đa 50');
    expect(tx.cartItem.create).not.toHaveBeenCalled();
  });

  it('enforces the quick-reply cap inside the seller lock transaction', async () => {
    const tx = {
      $queryRaw: jest.fn(),
      quickReply: { count: jest.fn().mockResolvedValue(50), create: jest.fn() },
    };
    const prisma = {
      sellerProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'seller-1' }) },
      $transaction: jest.fn(async (work: (value: typeof tx) => unknown) => work(tx)),
      auditLog: { create: jest.fn() },
    } as any;
    const service = new ChatService(prisma, {} as any, {} as any, { assertApproved: jest.fn() } as any, {} as any);

    await expect(service.createQuickReply('seller-user', { title: 'Reply', content: 'Hello' } as any)).rejects.toThrow(/50/);
    expect(tx.quickReply.create).not.toHaveBeenCalled();
  });
});
