import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const DEFAULT_VERSION_HISTORY_LIMIT = 10;
export const MAX_VERSION_HISTORY_LIMIT = 50;

export class ProductVersionHistoryQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    default: DEFAULT_VERSION_HISTORY_LIMIT,
    maximum: MAX_VERSION_HISTORY_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_VERSION_HISTORY_LIMIT)
  limit?: number = DEFAULT_VERSION_HISTORY_LIMIT;
}
