import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class CreatePayosPaymentDto {
  @ApiProperty()
  @IsString()
  orderId: string;
}
