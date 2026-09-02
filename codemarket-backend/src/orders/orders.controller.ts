import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MaintenanceScope, RoleName } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { MaintenanceScopes } from '../maintenance/maintenance-scope.decorator';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderQueryDto } from './dto/order-query.dto';
import { OrdersService } from './orders.service';
import { SellerApprovalGuard } from '../seller/seller-approval.guard';

@ApiTags('Orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @MaintenanceScopes(MaintenanceScope.CHECKOUT)
  @ApiOperation({ summary: 'Create order from current cart' })
  createOrder(@CurrentUser('id') userId: string, @Body() dto: CreateOrderDto) {
    return this.ordersService.createFromCart(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get current user order history' })
  @ApiOkResponse({ description: 'Current user orders' })
  findMine(@CurrentUser('id') userId: string) {
    return this.ordersService.findUserOrdersLegacy(userId);
  }

  @Get('page')
  @ApiOperation({ summary: 'Get paginated current user order history' })
  @ApiOkResponse({ description: 'Paginated current user orders' })
  findMinePage(@CurrentUser('id') userId: string, @Query() query: OrderQueryDto) {
    return this.ordersService.findUserOrders(userId, query);
  }

  @Get('seller')
  @UseGuards(RolesGuard, SellerApprovalGuard)
  @Roles(RoleName.seller, RoleName.admin)
  @ApiOperation({ summary: 'Seller orders containing seller products' })
  findSellerOrders(@CurrentUser('id') userId: string) {
    return this.ordersService.findSellerOrders(userId);
  }

  @Get('admin/all')
  @UseGuards(RolesGuard)
  @Roles(RoleName.admin)
  @ApiOperation({ summary: 'Admin gets all orders' })
  findAllAdmin() {
    return this.ordersService.findAllAdmin();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order detail with permission checks' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') orderId: string) {
    return this.ordersService.findOne(user.id, user.role, orderId);
  }
}
