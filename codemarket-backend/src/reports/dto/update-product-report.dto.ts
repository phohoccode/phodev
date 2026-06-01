import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductReportStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateProductReportDto {
  @ApiProperty({ enum: ProductReportStatus })
  @IsEnum(ProductReportStatus)
  status: ProductReportStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNote?: string;
}
