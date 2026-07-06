import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class CreateQuickReplyDto {
  @ApiProperty({ example: "Hướng dẫn cài đặt" })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title: string;

  @ApiProperty({ example: "Source code có README hướng dẫn chi tiết." })
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  content: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateQuickReplyDto {
  @ApiPropertyOptional({ example: "Hỗ trợ lỗi cài đặt" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({ example: "Bạn gửi ảnh lỗi terminal giúp mình nhé." })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  content?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class ReorderQuickRepliesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  ids: string[];
}
