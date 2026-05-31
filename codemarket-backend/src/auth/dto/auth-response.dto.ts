import { ApiProperty } from '@nestjs/swagger';
import { UserResponseDto } from '../../users/dto/user-response.dto';

export class AuthResponseDto {
  @ApiProperty()
  accessToken: string;

  @ApiProperty()
  refreshToken: string;

  @ApiProperty({ type: UserResponseDto })
  user: UserResponseDto;
}

export class MessageResponseDto {
  @ApiProperty()
  message: string;
}

export class ForgotPasswordResponseDto extends MessageResponseDto {
  @ApiProperty({
    description: 'MVP only. Later this token should be sent by email.',
  })
  resetToken: string;
}
