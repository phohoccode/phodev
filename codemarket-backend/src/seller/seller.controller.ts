import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { CreateSellerProductDto } from './dto/create-seller-product.dto';
import { UpdateSellerProductDto } from './dto/update-seller-product.dto';
import { UpsertSellerProfileDto } from './dto/upsert-seller-profile.dto';
import { SellerService } from './seller.service';

@ApiTags('Seller')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.seller, RoleName.admin)
@Controller('seller')
export class SellerController {
  constructor(private readonly sellerService: SellerService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Get seller profile' })
  getProfile(@CurrentUser('id') userId: string) {
    return this.sellerService.getProfile(userId);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Create or update seller profile' })
  upsertProfile(@CurrentUser('id') userId: string, @Body() dto: UpsertSellerProfileDto) {
    return this.sellerService.upsertProfile(userId, dto);
  }

  @Post('profile/avatar')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Upload seller shop avatar' })
  uploadProfileAvatar(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: any) {
    return this.sellerService.uploadProfileAvatar(user.id, user.role, file);
  }

  @Post('become')
  @Roles(RoleName.user, RoleName.seller, RoleName.admin)
  @ApiOperation({ summary: 'Create seller profile and promote current user to seller' })
  becomeSeller(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertSellerProfileDto) {
    return this.sellerService.becomeSeller(user.id, user.role, dto);
  }

  @Get('products')
  @ApiOperation({ summary: 'List seller products' })
  listProducts(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.listProducts(user.id, user.role);
  }

  @Post('products')
  @ApiOperation({ summary: 'Create seller product' })
  createProduct(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateSellerProductDto) {
    return this.sellerService.createProduct(user.id, user.role, dto);
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Get seller product detail' })
  getProduct(@CurrentUser() user: AuthenticatedUser, @Param('id') productId: string) {
    return this.sellerService.getProduct(user.id, user.role, productId);
  }

  @Patch('products/:id')
  @ApiOperation({ summary: 'Update seller product' })
  updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') productId: string,
    @Body() dto: UpdateSellerProductDto,
  ) {
    return this.sellerService.updateProduct(user.id, user.role, productId, dto);
  }

  @Patch('products/:id/submit')
  @ApiOperation({ summary: 'Submit product for admin approval' })
  submitProduct(@CurrentUser() user: AuthenticatedUser, @Param('id') productId: string) {
    return this.sellerService.submitProduct(user.id, user.role, productId);
  }

  @Patch('products/:id/hide')
  @ApiOperation({ summary: 'Hide product' })
  hideProduct(@CurrentUser() user: AuthenticatedUser, @Param('id') productId: string) {
    return this.sellerService.hideProduct(user.id, user.role, productId);
  }

  @Patch('products/:id/show')
  @ApiOperation({ summary: 'Show product by moving it back to pending approval' })
  showProduct(@CurrentUser() user: AuthenticatedUser, @Param('id') productId: string) {
    return this.sellerService.showProduct(user.id, user.role, productId);
  }

  @Delete('products/:id')
  @ApiOperation({ summary: 'Soft delete seller product' })
  softDeleteProduct(@CurrentUser() user: AuthenticatedUser, @Param('id') productId: string) {
    return this.sellerService.softDeleteProduct(user.id, user.role, productId);
  }

  @Post('products/:id/images')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Upload product preview image' })
  uploadImage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') productId: string,
    @UploadedFile() file: any,
  ) {
    return this.sellerService.uploadImage(user.id, user.role, productId, file);
  }

  @Post('products/:id/files')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Upload protected source file .zip/.rar' })
  uploadSourceFile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') productId: string,
    @UploadedFile() file: any,
  ) {
    return this.sellerService.uploadSourceFile(user.id, user.role, productId, file);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List orders containing seller products' })
  listOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.listOrders(user.id, user.role);
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Get seller-scoped order detail' })
  getOrder(@CurrentUser() user: AuthenticatedUser, @Param('id') orderId: string) {
    return this.sellerService.getOrder(user.id, user.role, orderId);
  }

  @Get('revenue')
  @ApiOperation({ summary: 'Get seller revenue report' })
  @ApiOkResponse({ description: 'Revenue summary by seller' })
  getRevenue(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.getRevenue(user.id, user.role);
  }

  @Get('reviews')
  @ApiOperation({ summary: 'List reviews for seller products' })
  listReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.listReviews(user.id, user.role);
  }
}
