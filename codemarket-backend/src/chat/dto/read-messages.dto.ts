import { ApiProperty } from "@nestjs/swagger";
import { IsString } from "class-validator";

export class ReadMessagesDto {
  @ApiProperty()
  @IsString()
  conversationId: string;
}
