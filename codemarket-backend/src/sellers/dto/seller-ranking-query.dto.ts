import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";

export const SELLER_RANKING_PERIODS = ["week", "month", "all"] as const;
export type SellerRankingPeriod = (typeof SELLER_RANKING_PERIODS)[number];

export class SellerRankingQueryDto {
  @ApiPropertyOptional({ enum: SELLER_RANKING_PERIODS, default: "month" })
  @IsOptional()
  @IsIn(SELLER_RANKING_PERIODS)
  period: SellerRankingPeriod = "month";

  @ApiPropertyOptional({ default: 10, maximum: 50 })
  @IsOptional()
  @Transform(({ value }) => Number(value))
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 10;
}
