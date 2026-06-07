import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { MailService } from '../auth/mail.service';

@Module({
  controllers: [WalletController],
  providers: [WalletService, MailService],
  exports: [WalletService],
})
export class WalletModule {}
