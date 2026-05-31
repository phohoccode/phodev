import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSellerProductDto {
  @ApiProperty()
  @IsString()
  categoryId: string;

  @ApiProperty({ example: 'SaaS Dashboard Next.js Starter' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional({ example: 'Production-ready dashboard starter.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDescription?: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ example: 1490000 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  demoUrl?: string;

  @ApiPropertyOptional({ type: [String], example: ['Next.js', 'NestJS'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  technologies?: string[];
}
