import { PartialType } from '@nestjs/swagger';
import { CreateSellerProductDto } from './create-seller-product.dto';

export class UpdateSellerProductDto extends PartialType(CreateSellerProductDto) {}
