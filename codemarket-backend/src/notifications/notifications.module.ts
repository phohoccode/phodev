import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module";
import { AdminNotificationService } from "./admin-notification.service";
import { AdminNotificationDeliveryWorker } from "./admin-notification-delivery.worker";
import { ProductReportNotificationService } from "./product-report-notification.service";

@Module({
  imports: [MailModule],
  providers: [
    AdminNotificationService,
    AdminNotificationDeliveryWorker,
    ProductReportNotificationService,
  ],
  exports: [
    AdminNotificationService,
    ProductReportNotificationService,
  ],
})
export class NotificationsModule {}
