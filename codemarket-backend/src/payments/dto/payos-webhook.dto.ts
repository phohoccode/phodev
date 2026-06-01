import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsString } from 'class-validator';

export class PayosWebhookDto {
  @ApiProperty()
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  desc: string;

  @ApiProperty()
  @IsBoolean()
  success: boolean;

  @ApiProperty()
  @IsObject()
  data: Record<string, unknown>;

  @ApiProperty()
  @IsString()
  signature: string;
}
