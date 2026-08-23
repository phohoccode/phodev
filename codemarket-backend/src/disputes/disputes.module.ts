import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { WalletModule } from '../wallet/wallet.module';
import {
  AdminDisputesController,
  DisputesController,
  MyDisputesController,
  SellerDisputesController,
} from './disputes.controller';
import { DisputesService } from './disputes.service';

@Module({
  imports: [NotificationsModule, WalletModule],
  controllers: [
    DisputesController,
    MyDisputesController,
    SellerDisputesController,
    AdminDisputesController,
  ],
  providers: [DisputesService],
})
export class DisputesModule {}
