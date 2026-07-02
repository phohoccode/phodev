import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

export class ListConversationsQueryDto {
  @ApiPropertyOptional({ description: "Search by participant, product, or last message" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}
