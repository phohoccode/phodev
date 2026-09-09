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
import { ShopActivityEventService } from "./shop-activity-event.service";
import { ShopActivityFanoutWorker } from "./shop-activity-fanout.worker";
import { ShopFollowEmailUnsubscribeService } from "./shop-follow-email-unsubscribe.service";
import { ShopFollowEmailController } from "./shop-follow-email.controller";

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
    ShopActivityEventService,
    ShopActivityFanoutWorker,
    ShopFollowEmailUnsubscribeService,
  ],
  controllers: [
    UserNotificationController,
    NotificationPreferenceController,
    ShopFollowEmailController,
  ],
  exports: [
    AdminNotificationService,
    ProductReportNotificationService,
    UserNotificationService,
    UserNotificationRealtimeService,
    UserEmailDeliveryService,
    NotificationPreferenceService,
    ShopActivityEventService,
    ShopFollowEmailUnsubscribeService,
  ],
})
export class NotificationsModule {}
