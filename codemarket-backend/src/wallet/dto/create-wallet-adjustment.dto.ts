import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from "class-validator";
import {
  SellerWalletAdjustmentDirection,
  SellerWalletAdjustmentReason,
  SellerWalletAdjustmentReferenceType,
} from "@prisma/client";

export class CreateWalletAdjustmentDto {
  @ApiProperty({ enum: SellerWalletAdjustmentDirection })
  @IsEnum(SellerWalletAdjustmentDirection)
  direction!: SellerWalletAdjustmentDirection;

  @ApiProperty({ example: "150000.00" })
  @IsString()
  @Matches(/^\d+(\.\d{1,2})?$/, { message: "Số tiền không hợp lệ." })
  amount!: string;

  @ApiProperty({ enum: SellerWalletAdjustmentReason })
  @IsEnum(SellerWalletAdjustmentReason)
  reason!: SellerWalletAdjustmentReason;

  @ApiProperty({ minLength: 3, maxLength: 2000 })
  @IsString()
  @Length(3, 2000)
  note!: string;

  @ApiPropertyOptional({ enum: SellerWalletAdjustmentReferenceType })
  @IsOptional()
  @IsEnum(SellerWalletAdjustmentReferenceType)
  referenceType?: SellerWalletAdjustmentReferenceType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(191)
  referenceId?: string;

  @ApiProperty({ minLength: 8, maxLength: 191 })
  @IsString()
  @Length(8, 191)
  idempotencyKey!: string;
}
