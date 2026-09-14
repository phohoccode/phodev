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
  MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE,
  MESSENGER_PRIVATE_LOOKUP_UNAVAILABLE_MESSAGE,
} from "../ai/prompts/messenger-system.prompt";
import {
  getMessengerConfig,
  MESSENGER_SEND_TIMEOUT_MS,
} from "./messenger.config";
import { MessengerConversationService } from "./messenger-conversation.service";
import { MessengerAccountLinkService } from "./messenger-account-link.service";
import {
  HANDOFF_CONFIRMATION,
  MessengerHandoffService,
} from "./messenger-handoff.service";
import {
  MessengerHandoffReason,
  MessengerMessageSenderType,
} from "@prisma/client";
import type { AdminMessengerReplyDto } from "./dto/admin-messenger.dto";
import type {
  MessengerTextMessage,
  MetaWebhookPayload,
} from "./types/messenger.types";
import { getMessengerStarter } from "./messenger-conversation-starters";

const TEST_MESSAGE = "hello";
const TEST_REPLY = "CodeMarket đã nhận được tin nhắn của bạn.";
const META_TEXT_MAX_CHARACTERS = 2_000;

@Injectable()
export class MessengerService {
  private readonly logger = new Logger(MessengerService.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AiService)
    private readonly aiService: Pick<
      AiService,
      "generateMessengerReply" | "summarizeMessengerConversation"
    >,
    private readonly conversations: MessengerConversationService,
    private readonly accountLinks: MessengerAccountLinkService,
    private readonly handoff: MessengerHandoffService,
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
    const messages = this.extractInboundMessages(payload);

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
        if (!message) continue;
        messages.push(message);
      }
    }

    return messages;
  }

  extractInboundMessages(payload: MetaWebhookPayload): MessengerTextMessage[] {
    if (!isRecord(payload) || payload.object !== "page") {
      return [];
    }

    const entries = Array.isArray(payload.entry) ? payload.entry : [];
    const messages: MessengerTextMessage[] = [];
    const config = getMessengerConfig(this.configService);

    for (const entry of entries) {
      if (!isRecord(entry) || !Array.isArray(entry.messaging)) continue;

      for (const event of entry.messaging) {
        const message =
          this.parseTextMessage(event, config.pageId) ??
          this.parsePostbackMessage(event, config.pageId);
        if (message) messages.push(message);
      }
    }

    return messages;
  }

  async sendTextMessage(psid: string, text: string): Promise<string | void> {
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
      const payload = (await response.json().catch(() => null)) as {
        message_id?: unknown;
      } | null;
      return typeof payload?.message_id === "string"
        ? payload.message_id
        : undefined;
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

  private parsePostbackMessage(
    event: unknown,
    configuredPageId?: string,
  ): MessengerTextMessage | undefined {
    if (
      !isRecord(event) ||
      !isRecord(event.sender) ||
      !isRecord(event.recipient) ||
      !isRecord(event.postback)
    ) {
      return undefined;
    }

    const senderPsid = stringValue(event.sender.id);
    const recipientPageId = stringValue(event.recipient.id);
    const payload = stringValue(event.postback.payload);
    const timestamp =
      typeof event.timestamp === "number" ? event.timestamp : undefined;
    if (!senderPsid || !recipientPageId || !payload || !timestamp) {
      return undefined;
    }
    if (configuredPageId && recipientPageId !== configuredPageId) {
      return undefined;
    }
    if (configuredPageId && senderPsid === configuredPageId) return undefined;

    const starter = getMessengerStarter(payload);
    if (!starter) return undefined;
    const digest = createHash("sha256")
      .update(`${senderPsid}\n${recipientPageId}\n${timestamp}\n${payload}`)
      .digest("hex");

    return {
      senderPsid,
      recipientPageId,
      mid: `postback:${digest}`,
      text: starter.messageText,
      timestamp,
      starterIntent: starter.intent,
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
        messages.map((message) => this.processMessage(message, TEST_REPLY)),
      );
      return;
    }
    await Promise.all(messages.map((message) => this.processMessage(message)));
  }

  private async processMessage(
    message: MessengerTextMessage,
    fixedReply?: string,
  ) {
    const persisted = await this.conversations.recordInbound(message);
    if (persisted.duplicate || !persisted.context || !persisted.messageId)
      return;
    const config = getMessengerConfig(this.configService);

    if (fixedReply) {
      if (message.text.trim().toLowerCase() !== TEST_MESSAGE) return;
      await this.sendAndTrack(
        message,
        persisted.context.conversationId,
        fixedReply,
        true,
        MessengerMessageSenderType.AI,
        false,
      );
      return;
    }

    const trusted =
      (await this.conversations.getTrustedContext(
        persisted.context.conversationId,
      )) ?? persisted.context;

    if (message.starterIntent === "HUMAN_SUPPORT") {
      await this.processHumanSupportStarter(message, trusted.conversationId);
      return;
    }
    if (!(await this.handoff.canAiRespond(trusted.conversationId))) return;

    if (message.starterIntent === "MY_ORDERS" && !trusted.linkedUserId) {
      const reply = await this.createAccountLinkReply(
        trusted.conversationId,
        config,
      );
      await this.sendAndTrack(
        message,
        trusted.conversationId,
        reply,
        false,
        MessengerMessageSenderType.SYSTEM,
        false,
      );
      return;
    }

    const conversation = await this.conversations.buildContext(
      trusted.conversationId,
      persisted.messageId,
    );
    const result = await this.aiService.generateMessengerReply({
      text: message.text,
      ...(message.starterIntent
        ? { trustedIntent: aiIntentForStarter(message.starterIntent) }
        : {}),
      conversation,
      toolContext: {
        conversationId: trusted.conversationId,
        linked: Boolean(trusted.linkedUserId),
        canRequestAccountLink:
          config.accountLinkingEnabled && trusted.linkStatus !== "LINKED",
        ...(trusted.linkedUserId ? { linkedUserId: trusted.linkedUserId } : {}),
      },
    });
    let reply = result.ok ? result.text : result.fallbackText;
    if (
      result.ok &&
      result.requestedActions?.includes("REQUEST_HUMAN_SUPPORT")
    ) {
      await this.sendAndTrack(
        message,
        trusted.conversationId,
        HANDOFF_CONFIRMATION,
        false,
        MessengerMessageSenderType.SYSTEM,
        false,
      );
      return;
    }
    if (
      result.ok &&
      result.requestedActions?.includes("REQUEST_ACCOUNT_LINK") &&
      !trusted.linkedUserId
    ) {
      reply = await this.createAccountLinkReply(trusted.conversationId, config);
    }
    await this.sendAndTrack(message, trusted.conversationId, reply, false);
    await this.maybeSummarize(trusted.conversationId);
  }

  private async processHumanSupportStarter(
    message: MessengerTextMessage,
    conversationId: string,
  ) {
    try {
      await this.handoff.requestHumanHandoff(conversationId, {
        reason: MessengerHandoffReason.CUSTOMER_REQUEST,
        summary: "Khách chọn gặp nhân viên hỗ trợ từ menu Messenger.",
      });
      await this.sendAndTrack(
        message,
        conversationId,
        HANDOFF_CONFIRMATION,
        false,
        MessengerMessageSenderType.SYSTEM,
        false,
      );
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: "messenger_starter_handoff_failed",
          reason:
            error instanceof Error ? error.constructor.name : "unknown_error",
        }),
      );
    }
  }

  private async createAccountLinkReply(
    conversationId: string,
    config: ReturnType<typeof getMessengerConfig>,
  ) {
    let reply = MESSENGER_PRIVATE_LOOKUP_UNAVAILABLE_MESSAGE;
    if (!config.accountLinkingEnabled) return reply;

    try {
      const link = await this.accountLinks.issue(conversationId);
      const suffix = `\n\nLiên kết tài khoản: ${link.url}\nLiên kết hết hạn sau ${config.linkTokenTtlMinutes} phút.`;
      reply = `${truncateText(
        MESSENGER_ACCOUNT_LINK_REQUIRED_MESSAGE,
        META_TEXT_MAX_CHARACTERS - Array.from(suffix).length,
      )}${suffix}`;
    } catch (error) {
      this.logger.warn(
        JSON.stringify({
          event: "messenger_account_link_issue_failed",
          reason:
            error instanceof Error ? error.constructor.name : "unknown_error",
        }),
      );
    }
    return reply;
  }

  private async sendAndTrack(
    message: MessengerTextMessage,
    conversationId: string,
    reply: string,
    testReply: boolean,
    senderType: MessengerMessageSenderType = MessengerMessageSenderType.AI,
    requireAiEligible = true,
  ) {
    if (requireAiEligible && !(await this.handoff.canAiRespond(conversationId)))
      return;
    const outbound = await this.conversations.createOutbound(
      conversationId,
      message.recipientPageId,
      reply,
      senderType,
    );
    try {
      if (
        requireAiEligible &&
        !(await this.handoff.canAiRespond(conversationId))
      ) {
        await this.conversations.markOutboundFailed(outbound.id);
        return;
      }
      const sendResult = await this.sendTextMessage(message.senderPsid, reply);
      await this.conversations.markOutboundSent(
        outbound.id,
        typeof sendResult === "string" ? sendResult : undefined,
      );
    } catch (error) {
      await this.conversations
        .markOutboundFailed(outbound.id)
        .catch(() => undefined);
      this.logReplyFailure(
        testReply ? "messenger_test_reply_failed" : "messenger_ai_reply_failed",
        message,
        error,
      );
    }
  }

  async sendAdminMessage(
    conversationId: string,
    adminId: string,
    dto: AdminMessengerReplyDto,
  ) {
    const outbound = await this.handoff.prepareAdminOutbound(
      conversationId,
      adminId,
      dto.text,
      dto.clientMessageId,
    );
    if (outbound.duplicate) {
      const { psid: _psid, ...safeResult } = outbound;
      return safeResult;
    }
    try {
      if (
        !(await this.handoff.canAdminSend(conversationId, adminId, outbound.id))
      ) {
        await this.conversations.markOutboundFailed(outbound.id);
        throw new ForbiddenException(
          "Conversation ownership changed before the message was sent",
        );
      }
      const messageId = await this.sendTextMessage(
        outbound.psid,
        outbound.text!,
      );
      await this.conversations.markOutboundSent(
        outbound.id,
        typeof messageId === "string" ? messageId : undefined,
      );
      await this.handoff.auditMessageResult(
        conversationId,
        adminId,
        outbound.id,
        true,
      );
      const { psid: _psid, ...safeResult } = outbound;
      return {
        ...safeResult,
        deliveryStatus: "SENT" as const,
        messengerMessageId: messageId ?? null,
      };
    } catch (error) {
      await this.conversations
        .markOutboundFailed(outbound.id)
        .catch(() => undefined);
      await this.handoff
        .auditMessageResult(conversationId, adminId, outbound.id, false)
        .catch(() => undefined);
      throw error;
    }
  }

  private async maybeSummarize(conversationId: string) {
    const prepared = await this.conversations.prepareSummary(conversationId);
    if (!prepared) return;
    const summary = await this.aiService.summarizeMessengerConversation({
      previousSummary: prepared.previousSummary,
      messages: prepared.messages,
    });
    if (!summary) return;
    await this.conversations.applySummary(
      conversationId,
      prepared.revision,
      prepared.throughMessageId,
      summary,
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

function truncateText(value: string, maximum: number) {
  const characters = Array.from(value);
  return characters.length <= maximum
    ? value
    : `${characters.slice(0, Math.max(0, maximum - 1)).join("")}…`;
}

function aiIntentForStarter(
  intent: NonNullable<MessengerTextMessage["starterIntent"]>,
) {
  switch (intent) {
    case "SEARCH_PRODUCTS":
      return "PRODUCT_SEARCH" as const;
    case "MY_ORDERS":
      return "ORDER_HISTORY" as const;
    case "PAYMENT_HELP":
      return "PAYMENT_GUIDE" as const;
    case "HUMAN_SUPPORT":
      return "HUMAN_SUPPORT" as const;
  }
}
