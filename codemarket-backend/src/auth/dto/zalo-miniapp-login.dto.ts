import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ZaloMiniAppLoginDto {
  @ApiProperty({ description: 'Access token issued by the Zalo Mini App SDK' })
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  accessToken: string;
}
