import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { MessengerController } from "./messenger.controller";
import { MessengerService } from "./messenger.service";
import { MessengerPersistenceModule } from "./messenger-persistence.module";

@Module({
  imports: [AiModule, MessengerPersistenceModule],
  controllers: [MessengerController],
  providers: [MessengerService],
  exports: [MessengerService],
})
export class MessengerModule {}
