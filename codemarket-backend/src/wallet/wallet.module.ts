import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { MailModule } from '../mail/mail.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SellerTransactionReleaseWorker } from './seller-transaction-release.worker';

@Module({
  imports: [MailModule, NotificationsModule],
  controllers: [WalletController],
  providers: [WalletService, SellerTransactionReleaseWorker],
  exports: [WalletService],
})
export class WalletModule {}
