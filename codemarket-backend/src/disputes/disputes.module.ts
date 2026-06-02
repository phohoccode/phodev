import { Module } from '@nestjs/common';
import {
  AdminDisputesController,
  DisputesController,
  MyDisputesController,
  SellerDisputesController,
} from './disputes.controller';
import { DisputesService } from './disputes.service';

@Module({
  controllers: [
    DisputesController,
    MyDisputesController,
    SellerDisputesController,
    AdminDisputesController,
  ],
  providers: [DisputesService],
})
export class DisputesModule {}
