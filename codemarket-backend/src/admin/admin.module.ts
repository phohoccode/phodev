import { Module } from '@nestjs/common';
import { MailService } from '../auth/mail.service';
import { WalletModule } from '../wallet/wallet.module';
import { CouponsModule } from '../coupons/coupons.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [WalletModule, CouponsModule],
  controllers: [AdminController],
  providers: [AdminService, MailService],
})
export class AdminModule {}
