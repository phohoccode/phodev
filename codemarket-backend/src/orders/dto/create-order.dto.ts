import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class CreateOrderDto {
  @ApiProperty({
    description: 'Stable key for one logical checkout attempt',
    example: '4b67e993-8f27-4890-9fe7-a39fa09996d7',
  })
  @IsString()
  @Length(16, 80)
  @Matches(/^[A-Za-z0-9_-]+$/)
  idempotencyKey!: string;
}
