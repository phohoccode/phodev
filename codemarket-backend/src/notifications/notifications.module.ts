import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module";
import { AdminNotificationService } from "./admin-notification.service";

@Module({
  imports: [MailModule],
  providers: [AdminNotificationService],
  exports: [AdminNotificationService],
})
export class NotificationsModule {}
