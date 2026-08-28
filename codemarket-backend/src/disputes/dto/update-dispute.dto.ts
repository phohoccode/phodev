import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DisputeStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export enum DisputeResolutionOutcome {
  SELLER_WON = 'SELLER_WON',
  BUYER_WON = 'BUYER_WON',
}

export class UpdateDisputeDto {
  @ApiProperty({ enum: DisputeStatus })
  @IsEnum(DisputeStatus)
  status: DisputeStatus;

  @ApiPropertyOptional({ enum: DisputeResolutionOutcome })
  @IsOptional()
  @IsEnum(DisputeResolutionOutcome)
  outcome?: DisputeResolutionOutcome;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  adminNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  resolution?: string;
}
