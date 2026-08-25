import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { R2CleanupBucket, R2CleanupJobStatus } from '@prisma/client';

export const R2_CLEANUP_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'nextAttemptAt',
  'attempts',
] as const;

export type R2CleanupSortField = (typeof R2_CLEANUP_SORT_FIELDS)[number];

export class R2CleanupJobQueryDto {
  @IsOptional()
  @IsEnum(R2CleanupJobStatus)
  status?: R2CleanupJobStatus;

  @IsOptional()
  @IsEnum(R2CleanupBucket)
  bucket?: R2CleanupBucket;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  reason?: string;

  @IsOptional()
  @IsDateString()
  createdFrom?: string;

  @IsOptional()
  @IsDateString()
  createdTo?: string;

  @IsOptional()
  @IsDateString()
  updatedFrom?: string;

  @IsOptional()
  @IsDateString()
  updatedTo?: string;

  @IsOptional()
  @IsIn(R2_CLEANUP_SORT_FIELDS)
  sortBy?: R2CleanupSortField = 'updatedAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
