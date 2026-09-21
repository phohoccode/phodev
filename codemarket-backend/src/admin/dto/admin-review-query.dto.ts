import { ReviewStatus } from "@prisma/client";
import { IsEnum, IsOptional } from "class-validator";
import { AdminQueryDto } from "./admin-query.dto";

export class AdminReviewQueryDto extends AdminQueryDto {
  @IsOptional()
  @IsEnum(ReviewStatus)
  status?: ReviewStatus;
}
