import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsString,
  MaxLength,
} from 'class-validator';

export const R2_CLEANUP_BULK_RETRY_LIMIT = 100;

export class R2CleanupBulkRetryDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(R2_CLEANUP_BULK_RETRY_LIMIT)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(191, { each: true })
  ids!: string[];
}
