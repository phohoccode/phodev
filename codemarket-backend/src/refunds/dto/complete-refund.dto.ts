import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CompleteRefundDto {
  @ApiProperty({ description: "Mã tham chiếu hoàn tiền thủ công" })
  @IsString()
  @MinLength(1)
  @MaxLength(191)
  providerReference: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adminNote?: string;
}
