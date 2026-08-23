import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { StorageModule } from '../storage/storage.module';
import { WalletModule } from '../wallet/wallet.module';
import {
  AdminDisputesController,
  DisputesController,
  MyDisputesController,
  SellerDisputesController,
} from './disputes.controller';
import { DisputesService } from './disputes.service';
import { DisputeAttachmentCleanupService } from './attachments/dispute-attachment-cleanup.service';

@Module({
  imports: [NotificationsModule, WalletModule, StorageModule],
  controllers: [
    DisputesController,
    MyDisputesController,
    SellerDisputesController,
    AdminDisputesController,
  ],
  providers: [DisputesService, DisputeAttachmentCleanupService],
  exports: [DisputeAttachmentCleanupService],
})
export class DisputesModule {}
