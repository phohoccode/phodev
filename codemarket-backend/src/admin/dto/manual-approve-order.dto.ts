import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

export class ManualApproveOrderDto {
  @ApiPropertyOptional({
    example: "Da kiem tra giao dich QR thanh cong tren ngan hang.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
