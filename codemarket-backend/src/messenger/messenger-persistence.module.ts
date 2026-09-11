import { Module } from "@nestjs/common";
import { MessengerAccountLinkController } from "./messenger-account-link.controller";
import { MessengerAccountLinkService } from "./messenger-account-link.service";
import { MessengerConversationService } from "./messenger-conversation.service";

@Module({
  controllers: [MessengerAccountLinkController],
  providers: [MessengerConversationService, MessengerAccountLinkService],
  exports: [MessengerConversationService, MessengerAccountLinkService],
})
export class MessengerPersistenceModule {}
