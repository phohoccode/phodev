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
import { CompleteRefundDto } from "./dto/complete-refund.dto";
import { CreateRefundRequestDto } from "./dto/create-refund-request.dto";
import { RefundQueryDto } from "./dto/refund-query.dto";
import { UpdateRefundDestinationDto } from "./dto/refund-destination.dto";
import { ReviewRefundDto } from "./dto/review-refund.dto";
import { RefundsService } from "./refunds.service";

@ApiTags("Refunds")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("refunds")
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Post()
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS)
  @ApiOperation({ summary: "Buyer requests a full refund for an order item" })
  request(
    @CurrentUser("id") buyerId: string,
    @Body() dto: CreateRefundRequestDto,
  ) {
    return this.refundsService.request(buyerId, dto);
  }

  @Get()
  listMine(@CurrentUser("id") buyerId: string, @Query() query: RefundQueryDto) {
    return this.refundsService.listMine(buyerId, query);
  }

  @Get(":id")
  getMine(@CurrentUser("id") buyerId: string, @Param("id") id: string) {
    return this.refundsService.getMine(buyerId, id);
  }

  @Patch(":id/destination")
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS)
  @ApiOperation({ summary: "Buyer updates an editable refund destination" })
  updateDestination(
    @CurrentUser("id") buyerId: string,
    @Param("id") id: string,
    @Body() dto: UpdateRefundDestinationDto,
  ) {
    return this.refundsService.updateDestination(buyerId, id, dto);
  }
}

@ApiTags("Admin Refunds")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.admin)
@Controller("admin/refunds")
export class AdminRefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Get()
  list(@Query() query: RefundQueryDto) {
    return this.refundsService.listAdmin(query);
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.refundsService.getAdmin(id);
  }

  @Post(":id/approve")
  approve(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: ReviewRefundDto,
  ) {
    return this.refundsService.approve(actorId, id, dto);
  }

  @Post(":id/reject")
  reject(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: ReviewRefundDto,
  ) {
    return this.refundsService.reject(actorId, id, dto);
  }

  @Post(":id/complete")
  complete(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: CompleteRefundDto,
  ) {
    return this.refundsService.completeManual(actorId, id, dto);
  }
}
