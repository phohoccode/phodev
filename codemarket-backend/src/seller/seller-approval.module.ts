import { Global, Module } from "@nestjs/common";
import { SellerApprovalGuard } from "./seller-approval.guard";
import { SellerApprovalService } from "./seller-approval.service";

@Global()
@Module({
  providers: [SellerApprovalGuard, SellerApprovalService],
  exports: [SellerApprovalGuard, SellerApprovalService],
})
export class SellerApprovalModule {}
