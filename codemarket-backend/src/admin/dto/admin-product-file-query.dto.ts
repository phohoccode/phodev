import { ProductStatus } from "@prisma/client";
import { Type } from "class-transformer";
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from "class-validator";
import { AdminQueryDto } from "./admin-query.dto";

export enum AdminProductFileState {
  CURRENT = "current",
  HISTORICAL = "historical",
}

export class AdminProductFileQueryDto extends AdminQueryDto {
  @IsOptional()
  @IsString()
  seller?: string;

  @IsOptional()
  @IsEnum(AdminProductFileState)
  state?: AdminProductFileState;

  @IsOptional()
  @IsIn(["zip", "rar"])
  fileType?: "zip" | "rar";

  @IsOptional()
  @IsEnum(ProductStatus)
  productStatus?: ProductStatus;

  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @IsOptional()
  @IsDateString()
  toDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minSize?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxSize?: number;
}
