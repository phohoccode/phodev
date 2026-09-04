import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { WalletModule } from '../wallet/wallet.module';
import { CouponsModule } from '../coupons/coupons.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { SellersModule } from '../sellers/sellers.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    WalletModule,
    CouponsModule,
    MailModule,
    NotificationsModule,
    SellersModule,
    StorageModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
