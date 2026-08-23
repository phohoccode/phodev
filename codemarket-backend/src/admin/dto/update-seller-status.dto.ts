import { ApiProperty } from "@nestjs/swagger";
import { SellerStatus } from "@prisma/client";
import { IsEnum } from "class-validator";

export class UpdateSellerStatusDto {
  @ApiProperty({ enum: SellerStatus })
  @IsEnum(SellerStatus)
  status: SellerStatus;
}
