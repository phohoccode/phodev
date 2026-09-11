import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AdminModule } from "./admin/admin.module";
import { AnnouncementsModule } from "./announcements/announcements.module";
import { AuthModule } from "./auth/auth.module";
import { CartModule } from "./cart/cart.module";
import { CouponsModule } from "./coupons/coupons.module";
import { ChatModule } from "./chat/chat.module";
import { DownloadsModule } from "./downloads/downloads.module";
import { DisputesModule } from "./disputes/disputes.module";
import { RequestLoggingMiddleware } from "./common/middleware/request-logging.middleware";
import { HealthModule } from "./health/health.module";
import { OrdersModule } from "./orders/orders.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PaymentsModule } from "./payments/payments.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ProductsModule } from "./products/products.module";
import { ReportsModule } from "./reports/reports.module";
import { RefundsModule } from "./refunds/refunds.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { RolesModule } from "./roles/roles.module";
import { SellerModule } from "./seller/seller.module";
import { SellerApprovalModule } from "./seller/seller-approval.module";
import { SellersModule } from "./sellers/sellers.module";
import { UsersModule } from "./users/users.module";
import { WalletModule } from "./wallet/wallet.module";
import { AppController } from "./app.controller";
import { MaintenanceGuard } from "./maintenance/maintenance.guard";
import { MaintenanceModule } from "./maintenance/maintenance.module";
import { MessengerModule } from "./messenger/messenger.module";
import { R2CleanupOperationsModule } from "./storage/r2-cleanup-operations.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env",
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    PrismaModule,
    RolesModule,
    UsersModule,
    AuthModule,
    CartModule,
    CouponsModule,
    ChatModule,
    OrdersModule,
    NotificationsModule,
    R2CleanupOperationsModule,
    PaymentsModule,
    DownloadsModule,
    DisputesModule,
    HealthModule,
    ProductsModule,
    ReportsModule,
    RefundsModule,
    ReviewsModule,
    SellerApprovalModule,
    SellerModule,
    SellersModule,
    AdminModule,
    AnnouncementsModule,
    WalletModule,
    MaintenanceModule,
    MessengerModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: MaintenanceGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggingMiddleware).forRoutes("*");
  }
}
