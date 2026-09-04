import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PRODUCT_VERSION_PATTERN } from '../../common/product-version.util';

export class CreateProductVersionDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(32)
  @Matches(PRODUCT_VERSION_PATTERN, {
    message: 'Phiên bản phải có định dạng major.minor.patch, ví dụ 1.2.0.',
  })
  version!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1, { message: 'Vui lòng nhập nội dung cập nhật.' })
  @MaxLength(5000, {
    message: 'Nội dung cập nhật không được vượt quá 5000 ký tự.',
  })
  changelog!: string;
}
