import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { normalizeCouponCode } from '../coupon-code.util';

export class ApplyCouponDto {
  @ApiProperty({ example: 'PHODEV20' })
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeCouponCode(value) : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Mã giảm giá không đúng định dạng.',
  })
  code: string;
}
