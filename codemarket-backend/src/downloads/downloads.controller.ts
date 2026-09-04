import { Controller, Get, Ip, Param, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { buildContentDisposition } from '../common/http/content-disposition.util';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { DownloadsService } from './downloads.service';
import { MaintenanceScope } from '@prisma/client';
import { MaintenanceScopes } from '../maintenance/maintenance-scope.decorator';
import { OrderQueryDto } from '../orders/dto/order-query.dto';
import { ProductVersionHistoryCursorPageDto, ProductVersionHistoryQueryDto } from '../common/dto/product-version-history-query.dto';

@ApiTags('Downloads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('downloads')
export class DownloadsController {
  constructor(private readonly downloadsService: DownloadsService) {}

  @Get()
  @ApiOperation({ summary: 'List purchased products available for download' })
  @ApiOkResponse({ description: 'Purchased products with retained versions' })
  findPurchasedProducts(@CurrentUser('id') userId: string) {
    return this.downloadsService.findPurchasedProducts(userId);
  }

  @Get('page')
  @ApiOperation({
    summary: 'Legacy: list purchased products with embedded retained versions',
    description: 'Preserved for compatibility. New web clients should use /downloads/summary/page.',
    deprecated: true,
  })
  findPurchasedProductsPage(
    @CurrentUser('id') userId: string,
    @Query() query: OrderQueryDto,
  ) {
    return this.downloadsService.findPurchasedProductsPage(userId, query);
  }

  @Get('summary/page')
  @ApiOperation({ summary: 'List purchased product summaries with pagination' })
  findPurchasedProductSummariesPage(
    @CurrentUser('id') userId: string,
    @Query() query: OrderQueryDto,
  ) {
    return this.downloadsService.findPurchasedProductSummariesPage(userId, query);
  }

  @Get('products/:productId')
  @ApiOperation({
    summary: 'Legacy: list every downloadable file for a purchased product',
    description: 'Deprecated. New clients must use the cursor-paginated /products/:productId/page endpoint.',
    deprecated: true,
  })
  findProductFiles(@CurrentUser('id') userId: string, @Param('productId') productId: string) {
    return this.downloadsService.findProductFiles(userId, productId);
  }

  @Get('products/:productId/page')
  @ApiOperation({ summary: 'List downloadable versions with cursor pagination' })
  @ApiOkResponse({ type: ProductVersionHistoryCursorPageDto })
  findProductFilesPage(
    @CurrentUser('id') userId: string,
    @Param('productId') productId: string,
    @Query() query: ProductVersionHistoryQueryDto,
  ) {
    return this.downloadsService.findProductFilesPage(userId, productId, query);
  }

  @Get('files/:productFileId')
  @MaintenanceScopes(MaintenanceScope.DOWNLOADS)
  @ApiOperation({ summary: 'Download source file after paid-order permission check' })
  async downloadFile(
    @CurrentUser('id') userId: string,
    @Param('productFileId') productFileId: string,
    @Ip() ipAddress: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.downloadsService.prepareDownload(userId, productFileId, {
      ipAddress,
      userAgent: request.headers['user-agent'],
    });

    response.set({
      'Content-Type': file.mimeType,
      'Content-Length': file.size.toString(),
      'Content-Disposition': buildContentDisposition(file.fileName),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });

    return new StreamableFile(file.stream);
  }
}
