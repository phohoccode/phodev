import { Module } from "@nestjs/common";
import { WalletModule } from "../wallet/wallet.module";
import {
  AdminRefundsController,
  RefundsController,
} from "./refunds.controller";
import { RefundsService } from "./refunds.service";

@Module({
  imports: [WalletModule],
  controllers: [RefundsController, AdminRefundsController],
  providers: [RefundsService],
  exports: [RefundsService],
})
export class RefundsModule {}
