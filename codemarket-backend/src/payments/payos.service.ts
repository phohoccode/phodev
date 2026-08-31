import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PayOS } from '@payos/node';

@Injectable()
export class PayosService {
  constructor(private readonly configService: ConfigService) {}

  private client() {
    const clientId = this.configService.get<string>('PAYOS_CLIENT_ID');
    const apiKey = this.configService.get<string>('PAYOS_API_KEY');
    const checksumKey = this.configService.get<string>('PAYOS_CHECKSUM_KEY');

    if (!clientId || !apiKey || !checksumKey) {
      throw new BadRequestException('payOS chưa được cấu hình');
    }

    return new PayOS({ clientId, apiKey, checksumKey });
  }

  createPaymentLink(data: {
    orderId: string;
    orderCode: number;
    amount: number;
    description: string;
    items: Array<{ name: string; quantity: number; price: number }>;
  }) {
    const frontendUrl = this.frontendUrl();
    const returnUrl =
      this.configService.get<string>('PAYOS_RETURN_URL') ??
      `${frontendUrl}/checkout/success`;
    const cancelUrl =
      this.configService.get<string>('PAYOS_CANCEL_URL') ??
      `${frontendUrl}/checkout/cancel`;

    return this.client().paymentRequests.create({
      orderCode: data.orderCode,
      amount: data.amount,
      description: data.description,
      items: data.items,
      returnUrl: this.withOrderId(returnUrl, data.orderId),
      cancelUrl: this.withOrderId(cancelUrl, data.orderId),
      expiredAt: Math.floor(Date.now() / 1000) + 15 * 60,
    });
  }

  verifyWebhook(body: unknown) {
    return this.client().webhooks.verify(body as any);
  }

  getPaymentLink(paymentLinkIdOrOrderCode: string | number) {
    return this.client().paymentRequests.get(paymentLinkIdOrOrderCode as any);
  }

  cancelPaymentLink(
    paymentLinkIdOrOrderCode: string | number,
    reason = 'Người mua đã hủy đơn hàng',
  ) {
    return this.client().paymentRequests.cancel(
      paymentLinkIdOrOrderCode as any,
      reason,
    );
  }

  private withOrderId(url: string, orderId: string) {
    const parsed = new URL(url);
    parsed.searchParams.set('orderId', orderId);
    return parsed.toString();
  }

  private frontendUrl() {
    const configured = this.configService.get<string>('FRONTEND_URL')?.trim();
    if (configured) return configured.replace(/\/+$/, '');
    return this.configService.get<string>('NODE_ENV') === 'production'
      ? 'https://phodev.xyz'
      : 'http://localhost:3000';
  }
}
