import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MaintenanceScope, RoleName } from "@prisma/client";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { MaintenanceScopes } from "../maintenance/maintenance-scope.decorator";
import { SellerApprovalGuard } from "../seller/seller-approval.guard";
import { CreatePayoutRequestDto } from "./dto/create-payout-request.dto";
import { MarkPayoutPaidDto } from "./dto/mark-payout-paid.dto";
import { RejectPayoutDto } from "./dto/reject-payout.dto";
import { UpdatePayoutMethodDto } from "./dto/update-payout-method.dto";
import { WalletQueryDto } from "./dto/wallet-query.dto";
import { CreateWalletAdjustmentDto } from "./dto/create-wallet-adjustment.dto";
import { WalletService } from "./wallet.service";

@ApiTags("Wallet")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Get("seller/wallet")
  @ApiOperation({ summary: "Get current seller wallet" })
  getWallet(@CurrentUser("id") userId: string) {
    return this.walletService.getSellerWallet(userId);
  }

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Get("seller/wallet/transactions")
  @ApiOperation({ summary: "List current seller wallet transactions" })
  getTransactions(
    @CurrentUser("id") userId: string,
    @Query() query: WalletQueryDto,
  ) {
    return this.walletService.getSellerTransactions(userId, query);
  }

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Get("seller/wallet/adjustments")
  getSellerWalletAdjustments(
    @CurrentUser("id") userId: string,
    @Query() query: WalletQueryDto,
  ) {
    return this.walletService.listSellerWalletAdjustments(userId, query);
  }

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Get("seller/payout-method")
  getPayoutMethod(@CurrentUser("id") userId: string) {
    return this.walletService.getPayoutMethod(userId);
  }

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Patch("seller/payout-method")
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  updatePayoutMethod(
    @CurrentUser("id") userId: string,
    @Body() dto: UpdatePayoutMethodDto,
  ) {
    return this.walletService.updatePayoutMethod(userId, dto);
  }

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Get("seller/payouts")
  getSellerPayouts(
    @CurrentUser("id") userId: string,
    @Query() query: WalletQueryDto,
  ) {
    return this.walletService.listSellerPayouts(userId, query);
  }

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Get("seller/payouts/limits")
  @ApiOperation({ summary: "Get current seller payout limits" })
  getSellerPayoutLimits(@CurrentUser("id") userId: string) {
    return this.walletService.getPayoutLimits(userId);
  }

  @Roles(RoleName.seller, RoleName.admin)
  @UseGuards(SellerApprovalGuard)
  @Post("seller/payouts")
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  createSellerPayout(
    @CurrentUser("id") userId: string,
    @Body() dto: CreatePayoutRequestDto,
  ) {
    return this.walletService.createPayoutRequest(userId, dto);
  }

  @Roles(RoleName.admin)
  @Get("admin/payouts")
  getAdminPayouts(@Query() query: WalletQueryDto) {
    return this.walletService.listAdminPayouts(query);
  }

  @Roles(RoleName.admin)
  @Get("admin/payouts/:id")
  getAdminPayout(@Param("id") id: string) {
    return this.walletService.getAdminPayout(id);
  }

  @Roles(RoleName.admin)
  @Patch("admin/payouts/:id/approve")
  approvePayout(@CurrentUser("id") actorId: string, @Param("id") id: string) {
    return this.walletService.approvePayout(actorId, id);
  }

  @Roles(RoleName.admin)
  @Patch("admin/payouts/:id/reject")
  rejectPayout(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: RejectPayoutDto,
  ) {
    return this.walletService.rejectPayout(actorId, id, dto);
  }

  @Roles(RoleName.admin)
  @Patch("admin/payouts/:id/mark-paid")
  markPayoutPaid(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: MarkPayoutPaidDto,
  ) {
    return this.walletService.markPayoutPaid(actorId, id, dto);
  }

  @Roles(RoleName.admin)
  @Get("admin/sellers/:sellerId/wallet")
  getAdminSellerWallet(@Param("sellerId") sellerId: string) {
    return this.walletService.getAdminSellerWallet(sellerId);
  }

  @Roles(RoleName.admin)
  @Post("admin/sellers/:sellerId/wallet-adjustments")
  @ApiOperation({ summary: "Adjust seller available wallet balance" })
  createWalletAdjustment(
    @CurrentUser("id") actorId: string,
    @Param("sellerId") sellerId: string,
    @Body() dto: CreateWalletAdjustmentDto,
  ) {
    return this.walletService.createWalletAdjustment(actorId, sellerId, dto);
  }

  @Roles(RoleName.admin)
  @Get("admin/sellers/:sellerId/wallet-adjustments")
  @ApiOperation({ summary: "List seller wallet adjustments" })
  listWalletAdjustments(
    @Param("sellerId") sellerId: string,
    @Query() query: WalletQueryDto,
  ) {
    return this.walletService.listWalletAdjustments(sellerId, query);
  }

  @Roles(RoleName.admin)
  @Get("admin/seller-transactions/pending")
  @ApiOperation({ summary: "List pending seller sale transactions" })
  getPendingSellerTransactions(@Query() query: WalletQueryDto) {
    return this.walletService.listPendingSellerTransactions(query);
  }

  @Roles(RoleName.admin)
  @Post("admin/seller-transactions/:id/release")
  @ApiOperation({
    summary: "Release pending seller revenue to available balance",
  })
  releaseSellerTransaction(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.walletService.releaseTransaction(actorId, id);
  }

  @Roles(RoleName.admin)
  @Post("admin/seller-transactions/:id/hold")
  @ApiOperation({ summary: "Move pending seller revenue to held balance" })
  holdSellerTransaction(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.walletService.holdTransaction(actorId, id);
  }

  @Roles(RoleName.admin)
  @Patch("admin/wallet-transactions/:id/release")
  releaseTransaction(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.walletService.releaseTransaction(actorId, id);
  }
}
