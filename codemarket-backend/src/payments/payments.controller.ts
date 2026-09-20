import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  NotFoundException,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { Throttle } from "@nestjs/throttler";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { AuthenticatedUser } from "../auth/interfaces/jwt-payload.interface";
import { MaintenanceScope, RoleName } from "@prisma/client";
import { AllowDuringMaintenance } from "../maintenance/allow-during-maintenance.decorator";
import { MaintenanceScopes } from "../maintenance/maintenance-scope.decorator";
import { CreatePayosPaymentDto } from "./dto/create-payos-payment.dto";
import { MockPaymentDto } from "./dto/mock-payment.dto";
import { PaymentsService } from "./payments.service";
import { OrderQueryDto } from "../orders/dto/order-query.dto";

@ApiTags("Payments")
@Controller()
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly configService: ConfigService,
  ) {}

  @Post("payments/mock")
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Mock payment and update order status when successful",
  })
  @ApiOkResponse({ description: "Payment record" })
  payMock(@CurrentUser("id") userId: string, @Body() dto: MockPaymentDto) {
    if (this.configService.get<string>("NODE_ENV") === "production") {
      throw new NotFoundException();
    }
    return this.paymentsService.payMock(userId, dto);
  }

  @Post("payments/payos/create")
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Create payOS payment link for an order" })
  createPayosPayment(
    @CurrentUser("id") userId: string,
    @Body() dto: CreatePayosPaymentDto,
  ) {
    return this.paymentsService.createPayosPayment(userId, dto);
  }

  @Post("orders/:orderId/cancel")
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Buyer cancels an unpaid order" })
  cancelOrder(
    @CurrentUser("id") userId: string,
    @Param("orderId") orderId: string,
  ) {
    return this.paymentsService.cancelOrder(userId, orderId);
  }

  @Post("admin/orders/:orderId/cancel")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Admin cancels an unpaid order" })
  cancelOrderAsAdmin(
    @CurrentUser("id") actorId: string,
    @Param("orderId") orderId: string,
  ) {
    return this.paymentsService.cancelOrder(actorId, orderId, RoleName.admin);
  }

  @Post("payments/payos/webhook")
  @AllowDuringMaintenance()
  @ApiOperation({ summary: "payOS payment webhook" })
  @HttpCode(200)
  handlePayosWebhook(@Body() dto: any) {
    return this.paymentsService.handlePayosWebhook(dto);
  }

  @Get("payments/orders/:orderId/status")
  @AllowDuringMaintenance()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get order payment status" })
  getOrderPaymentStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
  ) {
    return this.paymentsService.getOrderPaymentStatus(
      user.id,
      user.role,
      orderId,
    );
  }

  @Post("admin/payments/orders/:orderId/reconcile")
  @AllowDuringMaintenance()
  @Throttle({ default: { ttl: 60000, limit: 6 } })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Admin reconciles a payOS payment" })
  reconcilePayosPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
  ) {
    return this.paymentsService.reconcilePayosPayment(
      user.id,
      RoleName.admin,
      orderId,
    );
  }

  @Get("payments/:id")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get payment detail" })
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") paymentId: string,
  ) {
    return this.paymentsService.findOne(user.id, user.role, paymentId);
  }

  @Get("orders/:orderId/payments")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get payments for an order" })
  findByOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
  ) {
    return this.paymentsService.findByOrder(user.id, user.role, orderId);
  }

  @Get("orders/:orderId/payments/page")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get paginated payment attempts for an order" })
  findByOrderPage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("orderId") orderId: string,
    @Query() query: OrderQueryDto,
  ) {
    return this.paymentsService.findByOrderPage(
      user.id,
      user.role,
      orderId,
      query,
    );
  }
}
