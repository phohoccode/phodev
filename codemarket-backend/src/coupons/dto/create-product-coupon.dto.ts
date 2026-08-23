import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CouponType } from '@prisma/client';
import { normalizeCouponCode } from '../coupon-code.util';

export class CreateProductCouponDto {
  @ApiProperty({ example: 'PHODEV20' })
  @Transform(({ value }) =>
    typeof value === 'string' ? normalizeCouponCode(value) : value,
  )
  @IsString()
  @MinLength(3, { message: 'Mã giảm giá phải có ít nhất 3 ký tự.' })
  @MaxLength(30, { message: 'Mã giảm giá không được vượt quá 30 ký tự.' })
  @Matches(/^[A-Z0-9_-]+$/, {
    message: 'Mã giảm giá chỉ được chứa chữ cái, số, dấu gạch ngang và gạch dưới.',
  })
  code: string;

  @ApiProperty({ enum: CouponType })
  @IsEnum(CouponType, {
    message:
      'Loại giảm giá chưa hợp lệ. Vui lòng chọn giảm theo phần trăm hoặc số tiền cố định.',
  })
  type: CouponType;

  @ApiProperty({ example: 20 })
  @Type(() => Number)
  @IsNumber(
    { allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 },
    { message: 'Mức giảm phải là số hợp lệ, tối đa 2 chữ số thập phân.' },
  )
  @Min(0.01, { message: 'Mức giảm phải lớn hơn 0.' })
  value: number;

  @ApiPropertyOptional({ example: 300000, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 },
    {
      message:
        'Giá trị đơn hàng tối thiểu phải là số hợp lệ, tối đa 2 chữ số thập phân.',
    },
  )
  @Min(0, { message: 'Giá trị đơn hàng tối thiểu không được âm.' })
  @Max(9_999_999_999.99, {
    message: 'Giá trị đơn hàng tối thiểu vượt quá giới hạn cho phép.',
  })
  minOrderAmount?: number | null;

  @ApiPropertyOptional({ example: 200000, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 },
    {
      message: 'Mức giảm tối đa phải là số hợp lệ, tối đa 2 chữ số thập phân.',
    },
  )
  @Min(0.01, { message: 'Mức giảm tối đa phải lớn hơn 0.' })
  @Max(9_999_999_999.99, {
    message: 'Mức giảm tối đa vượt quá giới hạn cho phép.',
  })
  maxDiscount?: number | null;

  @ApiProperty({ example: 50 })
  @Type(() => Number)
  @IsInt({ message: 'Giới hạn sử dụng phải là số nguyên.' })
  @Min(1, { message: 'Giới hạn sử dụng phải ít nhất là 1.' })
  @Max(1_000_000, {
    message: 'Giới hạn sử dụng không được vượt quá 1.000.000.',
  })
  usageLimit: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Giới hạn mỗi tài khoản phải là số nguyên.' })
  @Min(1, { message: 'Giới hạn mỗi tài khoản phải ít nhất là 1.' })
  @Max(10_000, {
    message: 'Giới hạn mỗi tài khoản không được vượt quá 10.000.',
  })
  perUserLimit?: number;

  @ApiPropertyOptional({ example: '2026-08-15T00:00:00.000Z' })
  @IsOptional()
  @IsISO8601({}, { message: 'Ngày bắt đầu chưa đúng. Vui lòng nhập ngày giờ hợp lệ.' })
  startsAt?: string | null;

  @ApiPropertyOptional({ example: '2026-08-31T23:59:59.000Z' })
  @IsOptional()
  @IsISO8601({}, { message: 'Ngày hết hạn chưa đúng. Vui lòng nhập ngày giờ hợp lệ.' })
  endsAt?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'Thông tin trạng thái hoạt động chưa hợp lệ.' })
  isActive?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean({ message: 'Thông tin hiển thị công khai chưa hợp lệ.' })
  isPublic?: boolean;
}
