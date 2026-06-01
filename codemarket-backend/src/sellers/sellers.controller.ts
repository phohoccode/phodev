import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SellerProductsQueryDto } from './dto/seller-products-query.dto';
import { SellersService } from './sellers.service';

@ApiTags('Sellers')
@Controller('sellers')
export class SellersController {
  constructor(private readonly sellersService: SellersService) {}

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
