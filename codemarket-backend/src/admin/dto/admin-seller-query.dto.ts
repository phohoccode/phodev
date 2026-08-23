import { SellerStatus } from "@prisma/client";
import { IsEnum, IsOptional } from "class-validator";
import { AdminQueryDto } from "./admin-query.dto";

export class AdminSellerQueryDto extends AdminQueryDto {
  @IsOptional()
  @IsEnum(SellerStatus)
  status?: SellerStatus;
}
