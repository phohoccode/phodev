import { Module } from '@nestjs/common';
import { SellersController } from './sellers.controller';
import { SellersService } from './sellers.service';
import { SellerRankingService } from './seller-ranking.service';

@Module({
  controllers: [SellersController],
  providers: [SellersService, SellerRankingService],
  exports: [SellerRankingService],
})
export class SellersModule {}
