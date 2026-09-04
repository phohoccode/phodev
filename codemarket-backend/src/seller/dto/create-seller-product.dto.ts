import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDefined,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DEFAULT_MAX_PRODUCT_PRICE,
  DEFAULT_MIN_PRODUCT_PRICE,
} from '../../common/config/product-price.config';
import { CreateProductCouponDto } from '../../coupons/dto/create-product-coupon.dto';
import { PRODUCT_SOURCE_UPLOAD_ID_PATTERN } from './finalize-product-version.dto';

export class CreateSellerProductDto {
  @ApiPropertyOptional({
    description: 'Opaque ID returned by the direct source upload session.',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(PRODUCT_SOURCE_UPLOAD_ID_PATTERN, {
    message: 'Phiên tải tệp không hợp lệ.',
  })
  sourceUploadId?: string;

  @ApiProperty()
  @IsString()
  categoryId: string;

  @ApiProperty({ example: 'SaaS Dashboard Next.js Starter' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title: string;

  @ApiPropertyOptional({ example: 'Production-ready dashboard starter.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDescription?: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ example: 1490000 })
  @Type(() => Number)
  @IsDefined({ message: 'Vui lòng nhập giá sản phẩm' })
  @IsNumber(
    { allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 },
    { message: 'Giá sản phẩm phải là số hợp lệ' },
  )
  @Min(DEFAULT_MIN_PRODUCT_PRICE, {
    message: 'Giá sản phẩm quá thấp',
  })
  @Max(DEFAULT_MAX_PRODUCT_PRICE, {
    message: 'Giá sản phẩm quá cao',
  })
  price: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  demoUrl?: string;

  @ApiPropertyOptional({ type: [String], example: ['Next.js', 'NestJS'] })
  @IsOptional()
  @Transform(({ value }) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        return value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
      }
    }
    return value;
  })
  @IsArray()
  @IsString({ each: true })
  technologies?: string[];

  @ApiPropertyOptional({ type: CreateProductCouponDto })
  @IsOptional()
  @Transform(({ value }) => {
    let coupon = value;
    if (typeof coupon === 'string') {
      try {
        coupon = JSON.parse(coupon);
      } catch {
        return coupon;
      }
    }

    if (
      coupon instanceof CreateProductCouponDto ||
      !coupon ||
      Array.isArray(coupon) ||
      typeof coupon !== 'object'
    ) {
      return coupon;
    }

    return plainToInstance(CreateProductCouponDto, coupon);
  })
  @IsObject({
    message: 'Dữ liệu mã giảm giá phải là JSON hợp lệ.',
  })
  @ValidateNested()
  @Type(() => CreateProductCouponDto)
  initialCoupon?: CreateProductCouponDto;
}
