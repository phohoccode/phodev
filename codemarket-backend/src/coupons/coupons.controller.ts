import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MaintenanceScope, RoleName } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MaintenanceScopes } from '../maintenance/maintenance-scope.decorator';
import { SellerApprovalGuard } from '../seller/seller-approval.guard';
import { CreateProductCouponDto } from './dto/create-product-coupon.dto';
import { UpdateProductCouponDto } from './dto/update-product-coupon.dto';
import { OrderQueryDto } from '../orders/dto/order-query.dto';
import { CouponsService } from './coupons.service';

@ApiTags('Product coupons')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, SellerApprovalGuard)
@Roles(RoleName.seller, RoleName.admin)
@Controller('seller/products/:productId/coupons')
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Get()
  @ApiOperation({ summary: 'List coupons for an owned product' })
  list(
    @CurrentUser('id') userId: string,
    @Param('productId') productId: string,
  ) {
    return this.couponsService.listSellerCoupons(userId, productId);
  }

  @Get('page')
  @ApiOperation({ summary: 'Get paginated coupons for an owned product' })
  listPage(
    @CurrentUser('id') userId: string,
    @Param('productId') productId: string,
    @Query() query: OrderQueryDto,
  ) {
    return this.couponsService.listSellerCouponsPage(userId, productId, query);
  }

  @Post()
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({ summary: 'Create a coupon for an owned product' })
  create(
    @CurrentUser('id') userId: string,
    @Param('productId') productId: string,
    @Body() dto: CreateProductCouponDto,
  ) {
    return this.couponsService.createSellerCoupon(userId, productId, dto);
  }

  @Patch(':couponId')
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({ summary: 'Update a coupon for an owned product' })
  update(
    @CurrentUser('id') userId: string,
    @Param('productId') productId: string,
    @Param('couponId') couponId: string,
    @Body() dto: UpdateProductCouponDto,
  ) {
    return this.couponsService.updateSellerCoupon(
      userId,
      productId,
      couponId,
      dto,
    );
  }

  @Delete(':couponId')
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({ summary: 'Disable a coupon without deleting history' })
  disable(
    @CurrentUser('id') userId: string,
    @Param('productId') productId: string,
    @Param('couponId') couponId: string,
  ) {
    return this.couponsService.disableSellerCoupon(userId, productId, couponId);
  }
}
