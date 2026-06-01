import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductReportReason } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateProductReportDto {
  @ApiProperty({ enum: ProductReportReason })
  @IsEnum(ProductReportReason)
  reason: ProductReportReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description?: string;
}
