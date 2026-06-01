import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateDisputeCommentDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(3000)
  message: string;
}
