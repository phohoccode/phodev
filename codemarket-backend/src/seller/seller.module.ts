import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { CouponsModule } from '../coupons/coupons.module';
import { SellerController } from './seller.controller';
import { SellerService } from './seller.service';
import { SellersModule } from '../sellers/sellers.module';

@Module({
  imports: [StorageModule, CouponsModule, SellersModule],
  controllers: [SellerController],
  providers: [SellerService],
  exports: [SellerService],
})
export class SellerModule {}
