import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class ZaloMiniAppLinkDto {
  @ApiProperty({ description: 'Access token issued by the Zalo Mini App SDK' })
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  accessToken: string;

  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'StrongPass123' })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;
}
