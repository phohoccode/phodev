import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ConversationReportStatus } from "@prisma/client";
import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

export class UpdateChatReportStatusDto {
  @ApiProperty({ enum: ConversationReportStatus })
  @IsEnum(ConversationReportStatus)
  status: ConversationReportStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNote?: string;
}
