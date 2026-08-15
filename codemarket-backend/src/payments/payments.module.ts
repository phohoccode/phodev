import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PayosService } from './payos.service';
import { WalletModule } from '../wallet/wallet.module';
import { MailService } from '../auth/mail.service';
import { CouponsModule } from '../coupons/coupons.module';

@Module({
  imports: [WalletModule, CouponsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PayosService, MailService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
