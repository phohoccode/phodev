import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';

export class RoleResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: RoleName })
  name: RoleName;

  @ApiPropertyOptional()
  description?: string | null;
}
