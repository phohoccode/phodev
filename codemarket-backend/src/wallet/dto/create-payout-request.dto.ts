import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsString, Matches, Min } from 'class-validator';
import { ALLOWED_PAYOUT_AMOUNTS, MIN_PAYOUT_AMOUNT } from '../payout.constants';

export class CreatePayoutRequestDto {
  @ApiProperty({ example: '42ef1437-2343-4cc4-9d27-90689c027e14' })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{16,80}$/)
  idempotencyKey: string;

  @ApiProperty({ enum: ALLOWED_PAYOUT_AMOUNTS, example: 50000 })
  @Type(() => Number)
  @IsNumber()
  @Min(MIN_PAYOUT_AMOUNT, {
    message: 'Số dư khả dụng tối thiểu để rút tiền là 50.000đ.',
  })
  @IsIn(ALLOWED_PAYOUT_AMOUNTS, {
    message: 'Vui lòng chọn một mức rút tiền hợp lệ.',
  })
  amount: number;
}
