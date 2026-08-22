import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsDefined,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateMaintenanceDto {
  @ApiProperty({ example: true })
  @IsDefined()
  @IsBoolean()
  enabled: boolean;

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
}
