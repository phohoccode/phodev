import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { ProductsService } from "./products.service";
import { ProductQueryDto } from "./dto/product-query.dto";
import { OrderQueryDto } from "../orders/dto/order-query.dto";

@ApiTags("Products")
@Controller("products")
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findAll(query);
  }

  @Get("categories")
  categories() {
    return this.productsService.categories();
  }

  @Get(":productId/coupons/page")
  publicCouponsPage(
    @Param("productId") productId: string,
    @Query() query: OrderQueryDto,
  ) {
    return this.productsService.listPublicCouponsPage(productId, query);
  }

  @Get(":slug")
  findBySlug(@Param("slug") slug: string) {
    return this.productsService.findBySlug(slug);
  }
}
