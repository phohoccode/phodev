import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PayosService } from './payos.service';
import { WalletModule } from '../wallet/wallet.module';
import { MailModule } from '../mail/mail.module';
import { CouponsModule } from '../coupons/coupons.module';
import { RefundsModule } from '../refunds/refunds.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [WalletModule, CouponsModule, MailModule, RefundsModule, NotificationsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PayosService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
