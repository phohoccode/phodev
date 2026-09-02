import { DisputesService } from '../../src/disputes/disputes.service';
import { OrdersService } from '../../src/orders/orders.service';

describe('buyer DTO serialization boundaries', () => {
  it('does not expose dispute PII or raw author relations to a buyer', () => {
    const service = new DisputesService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const result = (service as any).serialize(
      {
        id: 'dispute-1',
        orderId: 'order-1',
        orderItemId: 'item-1',
        buyerId: 'buyer-1',
        sellerId: 'seller-1',
        reason: 'other',
        description: 'Description',
        status: 'open',
        createdAt: new Date(),
        resolvedAt: null,
        buyer: { id: 'buyer-1', email: 'buyer@example.com' },
        resolvedBy: { id: 'admin-1', email: 'admin@example.com' },
        order: { id: 'order-1', orderNumber: 'CM-1', status: 'paid', paidAt: null },
        orderItem: { id: 'item-1', productTitle: 'Product', productSlug: 'product', totalPrice: 100 },
        product: { id: 'product-1', title: 'Product', slug: 'product' },
        seller: { id: 'seller-1', shopName: 'Shop', slug: 'shop', userId: 'seller-user-1' },
        comments: [
          {
            id: 'comment-1',
            message: 'Reply',
            authorId: 'admin-1',
            authorRole: 'admin',
            createdAt: new Date(),
            author: { id: 'admin-1', email: 'admin@example.com', fullName: 'Admin' },
            attachments: null,
          },
        ],
      },
      'buyer',
    );

    expect(result).not.toHaveProperty('buyerId');
    expect(result).not.toHaveProperty('buyer');
    expect(result).not.toHaveProperty('resolvedBy');
    expect(result.comments[0]).not.toHaveProperty('authorId');
    expect(result.comments[0]).not.toHaveProperty('author');
    expect(result.comments[0].senderName).toBe('Admin');
    expect(result.seller).toEqual({
      id: 'seller-1',
      shopName: 'Shop',
      slug: 'shop',
    });
    expect(result.seller).not.toHaveProperty('userId');
  });

  it('does not expose internal order/user fields in buyer order DTOs', () => {
    const service = new OrdersService({} as never, {} as never, {} as never);
    const result = (service as any).serializeOrder(
      {
        id: 'order-1',
        userId: 'buyer-1',
        orderNumber: 'CM-1',
        status: 'paid',
        subtotal: 100,
        discountTotal: 0,
        total: 100,
        paidAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        items: [
          {
            id: 'item-1',
            productId: 'product-1',
            sellerId: 'seller-1',
            productTitle: 'Product',
            productSlug: 'product',
            unitPrice: 100,
            quantity: 1,
            totalPrice: 100,
            discountAmount: 0,
            couponId: 'coupon-1',
            couponCode: 'SAVE',
            couponType: 'fixed',
            couponValue: 10,
            product: { id: 'product-1', title: 'Product', slug: 'product', price: 100, files: [{ id: 'file-1' }] },
            seller: { id: 'seller-1', shopName: 'Shop', slug: 'shop', userId: 'seller-user-1' },
            refunds: [],
          },
        ],
        payments: [],
        couponRedemptions: [],
        user: { id: 'buyer-1', email: 'buyer@example.com' },
      },
      { audience: 'buyer' },
    );

    expect(result).not.toHaveProperty('userId');
    expect(result).not.toHaveProperty('user');
    expect(result).not.toHaveProperty('updatedAt');
    expect(result.items[0].seller).toEqual({ id: 'seller-1', shopName: 'Shop', slug: 'shop' });
    expect(result.items[0].product).toEqual({ id: 'product-1', title: 'Product', slug: 'product', price: 100 });
    expect(result.items[0]).not.toHaveProperty('couponId');
    expect(result.items[0]).toMatchObject({
      couponCode: 'SAVE',
      couponType: 'fixed',
      couponValue: 10,
    });
  });
});
