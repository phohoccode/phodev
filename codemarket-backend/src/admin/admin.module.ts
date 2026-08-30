import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { WalletModule } from '../wallet/wallet.module';
import { CouponsModule } from '../coupons/coupons.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { SellersModule } from '../sellers/sellers.module';

@Module({
  imports: [
    WalletModule,
    CouponsModule,
    MailModule,
    NotificationsModule,
    SellersModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
