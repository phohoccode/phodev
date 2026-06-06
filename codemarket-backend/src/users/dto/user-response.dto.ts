import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoleName, UserStatus } from '@prisma/client';

export class UserRoleResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: RoleName })
  name: RoleName;
}

export class UserResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  email: string;

  @ApiPropertyOptional()
  username?: string | null;

  @ApiPropertyOptional()
  fullName?: string | null;

  @ApiPropertyOptional()
  avatarUrl?: string | null;

  @ApiPropertyOptional()
  phone?: string | null;

  @ApiProperty({ enum: UserStatus })
  status: UserStatus;

  @ApiProperty({ type: UserRoleResponseDto })
  role: UserRoleResponseDto;

  @ApiProperty()
  hasSellerProfile: boolean;

  @ApiPropertyOptional()
  sellerProfileId?: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
