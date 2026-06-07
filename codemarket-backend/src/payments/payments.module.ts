import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PayosService } from './payos.service';
import { WalletModule } from '../wallet/wallet.module';
import { MailService } from '../auth/mail.service';

@Module({
  imports: [WalletModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PayosService, MailService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
