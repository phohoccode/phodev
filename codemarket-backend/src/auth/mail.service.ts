import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import {
  renderResetPasswordTemplate,
  renderResetPasswordText,
} from '../mail/templates/reset-password.template';
import {
  renderVerifyEmailTemplate,
  renderVerifyEmailText,
} from '../mail/templates/verify-email.template';
import {
  type SellerSaleSuccessItem,
  renderSellerSaleSuccessTemplate,
  renderSellerSaleSuccessText,
} from '../mail/templates/seller-sale-success.template';
import {
  renderSellerPayoutPaidTemplate,
  renderSellerPayoutPaidText,
} from '../mail/templates/seller-payout-paid.template';
import { renderBaseEmailTemplate } from '../mail/templates/base-email.template';

type MailPayload = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

type VerifyEmailPayload = {
  to: string;
  name?: string | null;
  verifyUrl: string;
  expiresInLabel?: string;
};

type ResetPasswordEmailPayload = {
  to: string;
  name?: string | null;
  resetUrl: string;
  expiresInLabel?: string;
};

type SellerSaleSuccessEmailPayload = {
  to: string;
  sellerName: string;
  orderCode: string;
  items: SellerSaleSuccessItem[];
  transactionDate: Date | string;
  revenueUrl?: string;
};

type SellerPayoutPaidEmailPayload = {
  to: string;
  sellerName: string;
  payoutCode: string;
  amount: number;
  bankName: string;
  accountNumberMasked: string;
  accountHolder: string;
  paidAt: Date | string;
  payoutUrl?: string;
};

type NotificationEmailPayload = {
  to: string;
  name?: string | null;
  subject: string;
  heading: string;
  intro: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  note?: string;
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured() {
    return Boolean(
      this.configService.get<string>('SMTP_HOST')?.trim() &&
        this.configService.get<string>('SMTP_USER')?.trim() &&
        this.configService.get<string>('SMTP_PASS')?.trim(),
    );
  }

  async sendPasswordResetEmail(payload: ResetPasswordEmailPayload) {
    await this.send({
      to: payload.to,
      subject: `Đặt lại mật khẩu ${this.appName()}`,
      text: renderResetPasswordText({
        name: payload.name,
        resetUrl: payload.resetUrl,
        appName: this.appName(),
        expiresInLabel: payload.expiresInLabel,
      }),
      html: renderResetPasswordTemplate({
        name: payload.name,
        resetUrl: payload.resetUrl,
        appName: this.appName(),
        expiresInLabel: payload.expiresInLabel,
      }),
    });
  }

  async sendVerificationEmail(payload: VerifyEmailPayload) {
    await this.send({
      to: payload.to,
      subject: `Xác minh tài khoản ${this.appName()}`,
      text: renderVerifyEmailText({
        name: payload.name,
        verifyUrl: payload.verifyUrl,
        appName: this.appName(),
        expiresInLabel: payload.expiresInLabel,
      }),
      html: renderVerifyEmailTemplate({
        name: payload.name,
        verifyUrl: payload.verifyUrl,
        appName: this.appName(),
        expiresInLabel: payload.expiresInLabel,
      }),
    });
  }

  async sendSellerSaleSuccessEmail(payload: SellerSaleSuccessEmailPayload) {
    const revenueUrl = payload.revenueUrl ?? `${this.frontendUrl()}/seller/revenue`;
    await this.send({
      to: payload.to,
      subject: `Bạn có đơn hàng mới trên ${this.appName()}`,
      text: renderSellerSaleSuccessText({
        sellerName: payload.sellerName,
        orderCode: payload.orderCode,
        items: payload.items,
        transactionDate: payload.transactionDate,
        revenueUrl,
        appName: this.appName(),
      }),
      html: renderSellerSaleSuccessTemplate({
        sellerName: payload.sellerName,
        orderCode: payload.orderCode,
        items: payload.items,
        transactionDate: payload.transactionDate,
        revenueUrl,
        appName: this.appName(),
      }),
    });
  }

  async sendSellerPayoutPaidEmail(payload: SellerPayoutPaidEmailPayload) {
    const payoutUrl = payload.payoutUrl ?? `${this.frontendUrl()}/seller/payouts`;
    await this.send({
      to: payload.to,
      subject: "Yêu cầu rút tiền đã được chuyển khoản thành công",
      text: renderSellerPayoutPaidText({
        sellerName: payload.sellerName,
        payoutCode: payload.payoutCode,
        amount: payload.amount,
        bankName: payload.bankName,
        accountNumberMasked: payload.accountNumberMasked,
        accountHolder: payload.accountHolder,
        paidAt: payload.paidAt,
        payoutUrl,
        appName: this.appName(),
      }),
      html: renderSellerPayoutPaidTemplate({
        sellerName: payload.sellerName,
        payoutCode: payload.payoutCode,
        amount: payload.amount,
        bankName: payload.bankName,
        accountNumberMasked: payload.accountNumberMasked,
        accountHolder: payload.accountHolder,
        paidAt: payload.paidAt,
        payoutUrl,
        appName: this.appName(),
      }),
    });
  }

  async sendNotificationEmail(payload: NotificationEmailPayload) {
    const ctaUrl = payload.ctaUrl ?? this.frontendUrl();
    const ctaLabel = payload.ctaLabel ?? 'Xem chi tiết';
    const greeting = payload.name ? `Xin chào ${payload.name},` : 'Xin chào,';
    await this.send({
      to: payload.to,
      subject: payload.subject,
      text: [
        payload.heading,
        '',
        greeting,
        payload.intro,
        payload.body,
        '',
        `${ctaLabel}: ${ctaUrl}`,
      ].join('\n'),
      html: renderBaseEmailTemplate({
        title: payload.subject,
        preheader: payload.intro,
        heading: payload.heading,
        intro: greeting,
        body: `${payload.intro}\n\n${payload.body}`,
        ctaLabel,
        ctaUrl,
        note: payload.note,
        appName: this.appName(),
      }),
    });
  }

  private async send(payload: MailPayload) {
    if (!this.isConfigured()) {
      if (this.configService.get<string>('NODE_ENV') !== 'production') {
        this.logger.debug(`[mail:dev] ${payload.subject} -> ${payload.to}`);
      }
      return;
    }

    const port = Number(this.configService.get<string>('SMTP_PORT') ?? 587);
    const transporter = createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port,
      secure: port === 465,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: {
        user: this.configService.get<string>('SMTP_USER'),
        pass: this.configService.get<string>('SMTP_PASS'),
      },
    });

    await transporter.sendMail({
      from:
        this.configService.get<string>('MAIL_FROM') ??
        `${this.appName()} <no-reply@phodev.store>`,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
  }

  private appName() {
    return this.configService.get<string>('APP_NAME') ?? 'PHODEV.STORE';
  }

  private frontendUrl() {
    const configured = this.configService.get<string>('FRONTEND_URL')?.trim();
    return (configured || 'http://localhost:3000').replace(/\/+$/, '');
  }
}
