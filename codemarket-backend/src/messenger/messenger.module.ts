import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { MessengerController } from "./messenger.controller";
import { MessengerService } from "./messenger.service";
import { MessengerPersistenceModule } from "./messenger-persistence.module";
import { MessengerAdminController } from "./messenger-admin.controller";

@Module({
  imports: [AiModule, MessengerPersistenceModule],
  controllers: [MessengerController, MessengerAdminController],
  providers: [MessengerService],
  exports: [MessengerService],
})
export class MessengerModule {}
