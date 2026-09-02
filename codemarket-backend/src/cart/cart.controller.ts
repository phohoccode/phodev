import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CartService } from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { ApplyCouponDto } from '../coupons/dto/apply-coupon.dto';
import { MaintenanceScope } from '@prisma/client';
import { MaintenanceScopes } from '../maintenance/maintenance-scope.decorator';

@ApiTags('Cart')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: 'Get current user cart' })
  @ApiOkResponse({ description: 'Current cart with items and subtotal' })
  getCart(@CurrentUser('id') userId: string) {
    return this.cartService.getCart(userId);
  }

  @Post('items')
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @ApiOperation({ summary: 'Add product to cart (maximum 50 items)' })
  addItem(@CurrentUser('id') userId: string, @Body() dto: AddCartItemDto) {
    return this.cartService.addItem(userId, dto);
  }

  @Delete('items/:itemId')
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @ApiOperation({ summary: 'Remove product from cart' })
  removeItem(@CurrentUser('id') userId: string, @Param('itemId') itemId: string) {
    return this.cartService.removeItem(userId, itemId);
  }

  @Post('items/:itemId/coupon')
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @ApiOperation({ summary: 'Apply a product coupon to a cart item' })
  applyCoupon(
    @CurrentUser('id') userId: string,
    @Param('itemId') itemId: string,
    @Body() dto: ApplyCouponDto,
  ) {
    return this.cartService.applyCoupon(userId, itemId, dto.code);
  }

  @Delete('items/:itemId/coupon')
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @ApiOperation({ summary: 'Remove a product coupon from a cart item' })
  removeCoupon(
    @CurrentUser('id') userId: string,
    @Param('itemId') itemId: string,
  ) {
    return this.cartService.removeCoupon(userId, itemId);
  }

  @Delete()
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @ApiOperation({ summary: 'Clear current cart' })
  clearCart(@CurrentUser('id') userId: string) {
    return this.cartService.clearCart(userId);
  }
}
