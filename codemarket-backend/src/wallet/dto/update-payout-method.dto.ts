import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdatePayoutMethodDto {
  @ApiProperty()
  @IsString()
  @MaxLength(100)
  bankName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  bankBin?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(50)
  bankAccountNumber: string;

  @ApiProperty()
  @IsString()
  @MaxLength(100)
  bankAccountName: string;
}
