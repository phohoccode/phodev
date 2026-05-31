import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { CartModule } from './cart/cart.module';
import { DownloadsModule } from './downloads/downloads.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { RolesModule } from './roles/roles.module';
import { SellerModule } from './seller/seller.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PrismaModule,
    RolesModule,
    UsersModule,
    AuthModule,
    CartModule,
    OrdersModule,
    PaymentsModule,
    DownloadsModule,
    SellerModule,
  ],
})
export class AppModule {}
