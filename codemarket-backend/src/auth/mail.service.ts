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

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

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

  private async send(payload: MailPayload) {
    const hasSmtp =
      this.configService.get<string>('SMTP_HOST') &&
      this.configService.get<string>('SMTP_USER') &&
      this.configService.get<string>('SMTP_PASS');

    if (!hasSmtp) {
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
}
