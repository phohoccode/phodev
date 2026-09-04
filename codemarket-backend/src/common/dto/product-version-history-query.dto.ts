import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const DEFAULT_VERSION_HISTORY_LIMIT = 10;
export const MAX_VERSION_HISTORY_LIMIT = 50;

export class ProductVersionHistoryQueryDto {
  @ApiPropertyOptional({
    description: 'Opaque cursor returned by the previous page',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  cursor?: string;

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

export class ProductVersionHistoryCursorPageDto {
  @ApiProperty({ type: 'array', items: { type: 'object' } })
  items!: unknown[];

  @ApiProperty({ type: String, nullable: true })
  nextCursor!: string | null;

  @ApiProperty()
  hasMore!: boolean;
}
