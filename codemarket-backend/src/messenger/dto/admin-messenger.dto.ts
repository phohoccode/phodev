import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  MessengerConversationStatus,
  MessengerHandoffReason,
} from "@prisma/client";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class AdminMessengerConversationQueryDto {
  @ApiPropertyOptional({ enum: MessengerConversationStatus })
  @IsOptional()
  @IsEnum(MessengerConversationStatus)
  status?: MessengerConversationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  pageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  q?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  assignedToMe?: boolean;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  unassigned?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

export class AdminMessengerMessageQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(191)
  before?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class AdminMessengerReplyDto {
  @IsString()
  @MaxLength(2000)
  text!: string;

  @IsUUID()
  clientMessageId!: string;
}

export class MessengerPageSettingDto {
  @IsBoolean()
  paused!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class RequestHumanSupportInputDto {
  @IsEnum(MessengerHandoffReason)
  reason!: MessengerHandoffReason;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  summary?: string;
}
