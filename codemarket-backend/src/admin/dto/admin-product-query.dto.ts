import { ProductStatus } from "@prisma/client";
import { IsEnum, IsOptional } from "class-validator";
import { AdminQueryDto } from "./admin-query.dto";

export class AdminProductQueryDto extends AdminQueryDto {
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;
}
