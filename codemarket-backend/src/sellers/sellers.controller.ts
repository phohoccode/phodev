import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SellerProductsQueryDto } from './dto/seller-products-query.dto';
import { SellersService } from './sellers.service';
import { SellerRankingQueryDto } from './dto/seller-ranking-query.dto';
import { SellerRankingService } from './seller-ranking.service';

@ApiTags('Sellers')
@Controller('sellers')
export class SellersController {
  constructor(
    private readonly sellersService: SellersService,
    private readonly sellerRankingService: SellerRankingService,
  ) {}

  @Get('ranking')
  getRanking(@Query() query: SellerRankingQueryDto) {
    return this.sellerRankingService.getRanking(query);
  }

  @Get(':slug')
  findPublicProfile(@Param('slug') slug: string) {
    return this.sellersService.findPublicProfile(slug);
  }

  @Get(':slug/products')
  findPublicProducts(
    @Param('slug') slug: string,
    @Query() query: SellerProductsQueryDto,
  ) {
    return this.sellersService.findPublicProducts(slug, query);
  }
}
