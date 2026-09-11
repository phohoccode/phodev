import { Module } from "@nestjs/common";
import { MessengerAccountLinkController } from "./messenger-account-link.controller";
import { MessengerAccountLinkService } from "./messenger-account-link.service";
import { MessengerConversationService } from "./messenger-conversation.service";
import { MessengerHandoffService } from "./messenger-handoff.service";
import { MaintenanceModule } from "../maintenance/maintenance.module";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [MaintenanceModule, NotificationsModule],
  controllers: [MessengerAccountLinkController],
  providers: [
    MessengerConversationService,
    MessengerAccountLinkService,
    MessengerHandoffService,
  ],
  exports: [
    MessengerConversationService,
    MessengerAccountLinkService,
    MessengerHandoffService,
  ],
})
export class MessengerPersistenceModule {}
