import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module";
import { AdminNotificationService } from "./admin-notification.service";
import { AdminNotificationDeliveryWorker } from "./admin-notification-delivery.worker";
import { ProductReportNotificationService } from "./product-report-notification.service";
import { UserNotificationController } from "./user-notification.controller";
import { UserNotificationService } from "./user-notification.service";
import { UserNotificationRealtimeService } from "./user-notification-realtime.service";

@Module({
  imports: [MailModule],
  providers: [
    AdminNotificationService,
    AdminNotificationDeliveryWorker,
    ProductReportNotificationService,
    UserNotificationService,
    UserNotificationRealtimeService,
  ],
  controllers: [UserNotificationController],
  exports: [
    AdminNotificationService,
    ProductReportNotificationService,
    UserNotificationService,
    UserNotificationRealtimeService,
  ],
})
export class NotificationsModule {}
