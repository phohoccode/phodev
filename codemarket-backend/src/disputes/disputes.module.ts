import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  AdminDisputesController,
  DisputesController,
  MyDisputesController,
  SellerDisputesController,
} from './disputes.controller';
import { DisputesService } from './disputes.service';

@Module({
  imports: [NotificationsModule],
  controllers: [
    DisputesController,
    MyDisputesController,
    SellerDisputesController,
    AdminDisputesController,
  ],
  providers: [DisputesService],
})
export class DisputesModule {}
