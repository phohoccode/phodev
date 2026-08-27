import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module";
import { AdminNotificationService } from "./admin-notification.service";
import { AdminNotificationDeliveryWorker } from "./admin-notification-delivery.worker";
import { ProductReportNotificationService } from "./product-report-notification.service";
import { UserNotificationController } from "./user-notification.controller";
import { UserNotificationService } from "./user-notification.service";
import { UserNotificationRealtimeService } from "./user-notification-realtime.service";
import { UserEmailDeliveryService } from "./user-email-delivery.service";
import { UserEmailDeliveryWorker } from "./user-email-delivery.worker";
import { NotificationPreferenceService } from "./notification-preference.service";
import { NotificationPreferenceController } from "./notification-preference.controller";

@Module({
  imports: [MailModule],
  providers: [
    AdminNotificationService,
    AdminNotificationDeliveryWorker,
    ProductReportNotificationService,
    UserNotificationService,
    UserNotificationRealtimeService,
    UserEmailDeliveryService,
    UserEmailDeliveryWorker,
    NotificationPreferenceService,
  ],
  controllers: [UserNotificationController, NotificationPreferenceController],
  exports: [
    AdminNotificationService,
    ProductReportNotificationService,
    UserNotificationService,
    UserNotificationRealtimeService,
    UserEmailDeliveryService,
    NotificationPreferenceService,
  ],
})
export class NotificationsModule {}
