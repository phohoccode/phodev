import { Module } from "@nestjs/common";
import { WalletModule } from "../wallet/wallet.module";
import {
  AdminRefundsController,
  RefundsController,
} from "./refunds.controller";
import { RefundsService } from "./refunds.service";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [WalletModule, NotificationsModule],
  controllers: [RefundsController, AdminRefundsController],
  providers: [RefundsService],
  exports: [RefundsService],
})
export class RefundsModule {}
