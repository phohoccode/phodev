import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  RawBody,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { AllowDuringMaintenance } from "../maintenance/allow-during-maintenance.decorator";
import { MessengerService } from "./messenger.service";
import type { MetaWebhookPayload } from "./types/messenger.types";

@ApiTags("Messenger")
@Controller("webhooks/meta/messenger")
@AllowDuringMaintenance()
@SkipThrottle()
export class MessengerController {
  constructor(private readonly messengerService: MessengerService) {}

  @Get()
  @Header("Content-Type", "text/plain")
  @ApiOperation({ summary: "Verify the Meta Messenger webhook" })
  verifyWebhook(
    @Query("hub.mode") mode?: string,
    @Query("hub.verify_token") verifyToken?: string,
    @Query("hub.challenge") challenge?: string,
  ) {
    this.messengerService.verifyWebhook(mode, verifyToken);
    return challenge ?? "";
  }

  @Post()
  @HttpCode(200)
  @Header("Content-Type", "text/plain")
  @ApiOperation({ summary: "Receive Meta Messenger webhook events" })
  receiveWebhook(
    @RawBody() rawBody: Buffer | undefined,
    @Headers("x-hub-signature-256") signature: string | undefined,
    @Body() payload: MetaWebhookPayload,
  ) {
    this.messengerService.acceptWebhook(rawBody, signature, payload);
    return "EVENT_RECEIVED";
  }
}
