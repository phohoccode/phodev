import { ApiProperty } from "@nestjs/swagger";
import { IsString, Matches, MaxLength, MinLength } from "class-validator";

const NO_CONTROL_CHARACTERS = /^[^\u0000-\u001F\u007F]+$/u;

export class RefundDestinationDto {
  @ApiProperty({ example: "VCB", maxLength: 20 })
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  @Matches(NO_CONTROL_CHARACTERS)
  bankCode: string;

  @ApiProperty({ example: "00123456789", minLength: 4, maxLength: 50 })
  @IsString()
  @MinLength(4)
  @MaxLength(50)
  @Matches(NO_CONTROL_CHARACTERS)
  accountNumber: string;

  @ApiProperty({ example: "NGUYỄN VĂN A", minLength: 2, maxLength: 150 })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  @Matches(NO_CONTROL_CHARACTERS)
  accountName: string;
}

export class UpdateRefundDestinationDto extends RefundDestinationDto {}
