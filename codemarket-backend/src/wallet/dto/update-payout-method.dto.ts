import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdatePayoutMethodDto {
  @ApiProperty()
  @Transform(({ value }) => String(value ?? '').trim())
  @IsString()
  @MaxLength(100)
  bankName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => String(value ?? '').trim())
  @IsString()
  @MaxLength(20)
  bankBin?: string;

  @ApiProperty()
  @Transform(({ value }) => String(value ?? '').trim())
  @IsString()
  @MaxLength(50)
  bankAccountNumber: string;

  @ApiProperty()
  @Transform(({ value }) => String(value ?? '').trim().toUpperCase())
  @IsString()
  @MaxLength(100)
  bankAccountName: string;
}
