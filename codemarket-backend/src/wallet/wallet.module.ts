import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { MailModule } from '../mail/mail.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SellerTransactionReleaseWorker } from './seller-transaction-release.worker';
import { StorageModule } from '../storage/storage.module';
import { PayoutEvidenceService } from './payout-evidence.service';

@Module({
  imports: [MailModule, NotificationsModule, StorageModule],
  controllers: [WalletController],
  providers: [WalletService, SellerTransactionReleaseWorker, PayoutEvidenceService],
  exports: [WalletService],
})
export class WalletModule {}
