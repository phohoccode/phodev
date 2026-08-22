import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { WalletModule } from '../wallet/wallet.module';
import { CouponsModule } from '../coupons/coupons.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [WalletModule, CouponsModule, MailModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
