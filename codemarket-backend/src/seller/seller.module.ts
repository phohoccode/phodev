import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { CouponsModule } from '../coupons/coupons.module';
import { SellerController } from './seller.controller';
import { SellerService } from './seller.service';

@Module({
  imports: [StorageModule, CouponsModule],
  controllers: [SellerController],
  providers: [SellerService],
  exports: [SellerService],
})
export class SellerModule {}
