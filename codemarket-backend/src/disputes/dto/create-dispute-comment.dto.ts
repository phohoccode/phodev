import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateDisputeCommentDto {
  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Nội dung phản hồi không được để trống.' })
  @MaxLength(2000, { message: 'Nội dung phản hồi không được vượt quá 2000 ký tự.' })
  message: string;
}
