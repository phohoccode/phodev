import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class UpsertSellerProfileDto {
  @ApiProperty({ example: "DevKit Studio" })
  @IsString()
  @MinLength(3)
  @MaxLength(80)
  shopName: string;

  @ApiPropertyOptional({ example: "Source code and dashboard templates." })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

}
