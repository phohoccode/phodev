import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';

type MailPayload = {
  to: string;
  subject: string;
  text: string;
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  async sendPasswordResetEmail(email: string, link: string) {
    await this.send({
      to: email,
      subject: 'Đặt lại mật khẩu CodeMarket',
      text: `Bạn có thể đặt lại mật khẩu tại liên kết sau: ${link}. Liên kết sẽ hết hạn sớm.`,
    });
  }

  async sendVerificationEmail(email: string, link: string) {
    await this.send({
      to: email,
      subject: 'Xác thực email CodeMarket',
      text: `Vui lòng xác thực tài khoản CodeMarket tại liên kết sau: ${link}.`,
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

    const transporter = createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port: Number(this.configService.get<string>('SMTP_PORT') ?? 587),
      secure: Number(this.configService.get<string>('SMTP_PORT') ?? 587) === 465,
      auth: {
        user: this.configService.get<string>('SMTP_USER'),
        pass: this.configService.get<string>('SMTP_PASS'),
      },
    });

    await transporter.sendMail({
      from:
        this.configService.get<string>('MAIL_FROM') ??
        'CodeMarket <no-reply@codemarket.local>',
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
    });
  }
}
