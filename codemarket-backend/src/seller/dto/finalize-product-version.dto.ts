import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';
import { CreateProductVersionDto } from './create-product-version.dto';

export const PRODUCT_SOURCE_UPLOAD_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(zip|rar)$/i;

export class FinalizeProductVersionDto extends CreateProductVersionDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(PRODUCT_SOURCE_UPLOAD_ID_PATTERN, {
    message: 'Phiên tải tệp không hợp lệ.',
  })
  uploadId!: string;
}
