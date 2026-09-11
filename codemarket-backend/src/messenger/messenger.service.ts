import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { AiService } from "../ai/ai.service";
import {
  getMessengerConfig,
  MESSENGER_DEDUPE_TTL_MS,
  MESSENGER_SEND_TIMEOUT_MS,
} from "./messenger.config";
import type {
  MessengerTextMessage,
  MetaWebhookPayload,
} from "./types/messenger.types";

const TEST_MESSAGE = "hello";
const TEST_REPLY = "CodeMarket đã nhận được tin nhắn của bạn.";

@Injectable()
export class MessengerService {
  private readonly logger = new Logger(MessengerService.name);
  private readonly processedMessageIds = new Map<string, number>();

  constructor(
    private readonly configService: ConfigService,
    @Inject(AiService)
    private readonly aiService: Pick<AiService, "generateMessengerReply">,
  ) {}

  verifyWebhook(mode?: string, token?: string) {
    const expectedToken = getMessengerConfig(this.configService).verifyToken;
    if (!expectedToken) {
      throw new ServiceUnavailableException(
        "Messenger webhook verification is not configured",
      );
    }

    if (
      mode !== "subscribe" ||
      !token ||
      !this.secureStringEqual(token, expectedToken)
    ) {
      throw new ForbiddenException("Messenger webhook verification failed");
    }
  }

  acceptWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
    payload: MetaWebhookPayload,
  ) {
    this.verifySignature(rawBody, signature);
    const messages = this.extractTextMessages(payload);

    if (messages.length > 0) {
      setImmediate(() => {
        void this.processMessages(messages).catch((error) => {
          this.logger.error(
            JSON.stringify({
              event: "messenger_dispatch_failed",
              reason:
                error instanceof Error
                  ? error.constructor.name
                  : "unknown_error",
            }),
          );
        });
      });
    }
  }

  extractTextMessages(payload: MetaWebhookPayload): MessengerTextMessage[] {
    if (!isRecord(payload) || payload.object !== "page") {
      return [];
    }

    const entries = Array.isArray(payload.entry) ? payload.entry : [];
    const messages: MessengerTextMessage[] = [];
    const config = getMessengerConfig(this.configService);

    for (const entry of entries) {
      if (!isRecord(entry) || !Array.isArray(entry.messaging)) continue;

      for (const event of entry.messaging) {
        const message = this.parseTextMessage(event, config.pageId);
        if (!message || this.isDuplicate(message.mid)) continue;
        messages.push(message);
      }
    }

    return messages;
  }

  async sendTextMessage(psid: string, text: string): Promise<void> {
    const config = getMessengerConfig(this.configService);
    if (!config.pageAccessToken) {
      throw new ServiceUnavailableException(
        "Messenger sending is not configured",
      );
    }
    if (!psid.trim() || !text.trim()) {
      throw new BadRequestException(
        "Messenger recipient and text are required",
      );
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      MESSENGER_SEND_TIMEOUT_MS,
    );

    try {
      const response = await fetch(
        `https://graph.facebook.com/${config.graphApiVersion}/me/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.pageAccessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_type: "RESPONSE",
            recipient: { id: psid },
            message: { text },
          }),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        this.logger.error(
          JSON.stringify({
            event: "messenger_send_failed",
            status: response.status,
          }),
        );
        throw new BadGatewayException("Meta Messenger Send API request failed");
      }
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;

      this.logger.error(
        JSON.stringify({
          event: "messenger_send_failed",
          reason: error instanceof Error ? error.name : "unknown_error",
        }),
      );
      throw new BadGatewayException("Meta Messenger Send API request failed");
    } finally {
      clearTimeout(timeout);
    }
  }

  private verifySignature(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ) {
    const appSecret = getMessengerConfig(this.configService).appSecret;
    if (!appSecret) {
      throw new ServiceUnavailableException(
        "Messenger signature verification is not configured",
      );
    }
    if (!rawBody || !signature?.startsWith("sha256=")) {
      throw new ForbiddenException("Invalid Messenger webhook signature");
    }

    const suppliedDigest = signature.slice("sha256=".length);
    if (!/^[a-fA-F0-9]{64}$/.test(suppliedDigest)) {
      throw new ForbiddenException("Invalid Messenger webhook signature");
    }

    const expected = createHmac("sha256", appSecret).update(rawBody).digest();
    const supplied = Buffer.from(suppliedDigest, "hex");

    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      throw new ForbiddenException("Invalid Messenger webhook signature");
    }
  }

  private parseTextMessage(
    event: unknown,
    configuredPageId?: string,
  ): MessengerTextMessage | undefined {
    if (
      !isRecord(event) ||
      !isRecord(event.sender) ||
      !isRecord(event.recipient)
    ) {
      return undefined;
    }
    if (!isRecord(event.message) || event.message.is_echo === true) {
      return undefined;
    }

    const senderPsid = stringValue(event.sender.id);
    const recipientPageId = stringValue(event.recipient.id);
    const mid = stringValue(event.message.mid);
    const text = stringValue(event.message.text);

    if (!senderPsid || !recipientPageId || !mid || !text) return undefined;
    if (configuredPageId && recipientPageId !== configuredPageId)
      return undefined;
    if (configuredPageId && senderPsid === configuredPageId) return undefined;

    return {
      senderPsid,
      recipientPageId,
      mid,
      text,
      timestamp:
        typeof event.timestamp === "number" ? event.timestamp : undefined,
    };
  }

  private async processMessages(messages: MessengerTextMessage[]) {
    const config = getMessengerConfig(this.configService);
    if (config.testReplyEnabled) {
      if (config.aiEnabled) {
        this.logger.warn(
          JSON.stringify({
            event: "messenger_auto_reply_flag_conflict",
            behavior: "test_reply_precedence",
          }),
        );
      }

      await Promise.all(
        messages.map(async (message) => {
          if (message.text.trim().toLowerCase() !== TEST_MESSAGE) return;

          try {
            await this.sendTextMessage(message.senderPsid, TEST_REPLY);
          } catch (error) {
            this.logReplyFailure("messenger_test_reply_failed", message, error);
          }
        }),
      );
      return;
    }

    if (!config.aiEnabled) return;

    await Promise.all(
      messages.map(async (message) => {
        const result = await this.aiService.generateMessengerReply({
          text: message.text,
        });
        const reply = result.ok ? result.text : result.fallbackText;

        try {
          await this.sendTextMessage(message.senderPsid, reply);
        } catch (error) {
          this.logReplyFailure("messenger_ai_reply_failed", message, error);
        }
      }),
    );
  }

  private logReplyFailure(
    event: "messenger_test_reply_failed" | "messenger_ai_reply_failed",
    message: MessengerTextMessage,
    error: unknown,
  ) {
    this.logger.error(
      JSON.stringify({
        event,
        mid: message.mid,
        reason:
          error instanceof Error ? error.constructor.name : "unknown_error",
      }),
    );
  }

  private isDuplicate(mid: string) {
    const now = Date.now();
    for (const [storedMid, expiresAt] of this.processedMessageIds) {
      if (expiresAt <= now) this.processedMessageIds.delete(storedMid);
    }

    const existingExpiry = this.processedMessageIds.get(mid);
    if (existingExpiry && existingExpiry > now) return true;

    this.processedMessageIds.set(mid, now + MESSENGER_DEDUPE_TTL_MS);
    return false;
  }

  private secureStringEqual(actual: string, expected: string) {
    const actualDigest = createHash("sha256").update(actual).digest();
    const expectedDigest = createHash("sha256").update(expected).digest();
    return timingSafeEqual(actualDigest, expectedDigest);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
