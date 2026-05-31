import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateOrderDto {
  @ApiPropertyOptional({ description: 'Reserved for coupon flow' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  couponCode?: string;
}
