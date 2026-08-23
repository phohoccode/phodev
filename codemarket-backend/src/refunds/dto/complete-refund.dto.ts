import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";

export class CompleteRefundDto {
  @ApiProperty({ description: "Mã tham chiếu hoàn tiền thủ công" })
  @IsString()
  @MaxLength(191)
  manualRefundReference: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNote?: string;
}
