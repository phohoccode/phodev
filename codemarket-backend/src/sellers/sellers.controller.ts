import {
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Body,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { SellerProductsQueryDto } from "./dto/seller-products-query.dto";
import { SellersService } from "./sellers.service";
import { SellerRankingQueryDto } from "./dto/seller-ranking-query.dto";
import { SellerRankingService } from "./seller-ranking.service";
import { UpdateShopFollowPreferencesDto } from "./dto/update-shop-follow-preferences.dto";
import { FollowedShopsQueryDto } from "./dto/followed-shops-query.dto";

@ApiTags("Sellers")
@Controller("sellers")
export class SellersController {
  constructor(
    private readonly sellersService: SellersService,
    private readonly sellerRankingService: SellerRankingService,
  ) {}

  @Get("ranking")
  getRanking(@Query() query: SellerRankingQueryDto) {
    return this.sellerRankingService.getRanking(query);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get("following")
  getFollowing(
    @CurrentUser("id") userId: string,
    @Query() query: FollowedShopsQueryDto,
  ) {
    return this.sellersService.getFollowing(userId, query);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get(":sellerId/follow")
  getFollowState(
    @CurrentUser("id") userId: string,
    @Param("sellerId") sellerId: string,
  ) {
    return this.sellersService.getFollowState(userId, sellerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post(":sellerId/follow")
  follow(
    @CurrentUser("id") userId: string,
    @Param("sellerId") sellerId: string,
  ) {
    return this.sellersService.follow(userId, sellerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete(":sellerId/follow")
  unfollow(
    @CurrentUser("id") userId: string,
    @Param("sellerId") sellerId: string,
  ) {
    return this.sellersService.unfollow(userId, sellerId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch(":sellerId/follow")
  updateFollowPreferences(
    @CurrentUser("id") userId: string,
    @Param("sellerId") sellerId: string,
    @Body() dto: UpdateShopFollowPreferencesDto,
  ) {
    return this.sellersService.updateFollowPreferences(userId, sellerId, dto);
  }

  @Get(":slug")
  findPublicProfile(@Param("slug") slug: string) {
    return this.sellersService.findPublicProfile(slug);
  }

  @Get(":slug/products")
  findPublicProducts(
    @Param("slug") slug: string,
    @Query() query: SellerProductsQueryDto,
  ) {
    return this.sellersService.findPublicProducts(slug, query);
  }
}
