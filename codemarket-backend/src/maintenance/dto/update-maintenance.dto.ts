import { Transform } from "class-transformer";
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MaintenanceMode, MaintenanceScope } from "@prisma/client";

export class UpdateMaintenanceDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ enum: MaintenanceMode, example: MaintenanceMode.HARD })
  @IsOptional()
  @IsEnum(MaintenanceMode)
  mode?: MaintenanceMode;

  @ApiPropertyOptional({
    example: "Hệ thống đang được nâng cấp.",
    nullable: true,
    maxLength: 1000,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === null || value === undefined) return value;
    if (typeof value !== "string") return value;
    return value.trim() || null;
  })
  @IsString()
  @MaxLength(1000)
  message?: string | null;

  @ApiPropertyOptional({ nullable: true, format: "date-time" })
  @IsOptional()
  @IsISO8601({ strict: true })
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true, format: "date-time" })
  @IsOptional()
  @IsISO8601({ strict: true })
  endsAt?: string | null;

  @ApiPropertyOptional({
    enum: MaintenanceScope,
    isArray: true,
    example: [MaintenanceScope.CHECKOUT, MaintenanceScope.CHAT],
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(MaintenanceScope, { each: true })
  blockedScopes?: MaintenanceScope[];
}
