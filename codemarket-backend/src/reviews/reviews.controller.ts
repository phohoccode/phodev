import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { CreateReviewDto } from "./dto/create-review.dto";
import { MaintenanceScope } from "@prisma/client";
import { MaintenanceScopes } from "../maintenance/maintenance-scope.decorator";
import { ReviewsService } from "./reviews.service";
import { ReviewQueryDto } from "./dto/review-query.dto";

@ApiTags("Reviews")
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get("products/:productId/reviews")
  list(@Param("productId") productId: string) {
    return this.reviewsService.list(productId);
  }

  @Get("products/:productId/reviews/page")
  listPage(
    @Param("productId") productId: string,
    @Query() query: ReviewQueryDto,
  ) {
    return this.reviewsService.listPage(productId, query);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get("products/:productId/reviews/eligibility")
  eligibility(
    @CurrentUser("id") userId: string,
    @Param("productId") productId: string,
  ) {
    return this.reviewsService.eligibility(userId, productId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post("products/:productId/reviews")
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS)
  create(
    @CurrentUser("id") userId: string,
    @Param("productId") productId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.create(userId, productId, dto);
  }
}
