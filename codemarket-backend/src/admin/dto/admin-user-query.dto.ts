import { RoleName, UserStatus } from "@prisma/client";
import { IsEnum, IsOptional } from "class-validator";
import { AdminQueryDto } from "./admin-query.dto";

export class AdminUserQueryDto extends AdminQueryDto {
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @IsOptional()
  @IsEnum(RoleName)
  role?: RoleName;
}
