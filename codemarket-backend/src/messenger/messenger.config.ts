import { ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export const DEFAULT_META_GRAPH_API_VERSION = "v26.0";
export const MESSENGER_SEND_TIMEOUT_MS = 5_000;

export type MessengerConfig = {
  appSecret?: string;
  verifyToken?: string;
  pageAccessToken?: string;
  pageId?: string;
  graphApiVersion: string;
  testReplyEnabled: boolean;
  aiEnabled: boolean;
  memoryEnabled: boolean;
  accountLinkingEnabled: boolean;
  privateToolsEnabled: boolean;
  humanHandoffEnabled: boolean;
  adminReplyEnabled: boolean;
  contextRecentMessages: number;
  contextMaxChars: number;
  summaryTriggerMessages: number;
  linkTokenTtlMinutes: number;
  linkTokenRateLimit: number;
  frontendUrl?: string;
};

export function getMessengerConfig(config: ConfigService): MessengerConfig {
  const graphApiVersion =
    clean(config.get<string>("META_GRAPH_API_VERSION")) ??
    DEFAULT_META_GRAPH_API_VERSION;

  if (!/^v\d+\.\d+$/.test(graphApiVersion)) {
    throw new ServiceUnavailableException(
      "Messenger Graph API version is not configured correctly",
    );
  }

  return {
    appSecret: clean(config.get<string>("META_APP_SECRET")),
    verifyToken: clean(config.get<string>("META_WEBHOOK_VERIFY_TOKEN")),
    pageAccessToken: clean(config.get<string>("META_PAGE_ACCESS_TOKEN")),
    pageId: clean(config.get<string>("META_PAGE_ID")),
    graphApiVersion,
    testReplyEnabled:
      clean(
        config.get<string>("META_MESSENGER_TEST_REPLY_ENABLED"),
      )?.toLowerCase() === "true",
    aiEnabled:
      clean(config.get<string>("MESSENGER_AI_ENABLED"))?.toLowerCase() ===
      "true",
    memoryEnabled: booleanValue(
      config,
      "MESSENGER_CONVERSATION_MEMORY_ENABLED",
    ),
    accountLinkingEnabled: booleanValue(
      config,
      "MESSENGER_ACCOUNT_LINKING_ENABLED",
    ),
    privateToolsEnabled: booleanValue(
      config,
      "MESSENGER_PRIVATE_TOOLS_ENABLED",
    ),
    humanHandoffEnabled: booleanValue(
      config,
      "MESSENGER_HUMAN_HANDOFF_ENABLED",
    ),
    adminReplyEnabled: booleanValue(config, "MESSENGER_ADMIN_REPLY_ENABLED"),
    contextRecentMessages: integerValue(
      config,
      "MESSENGER_CONTEXT_RECENT_MESSAGES",
      8,
      1,
      20,
    ),
    contextMaxChars: integerValue(
      config,
      "MESSENGER_CONTEXT_MAX_CHARS",
      8_000,
      1_000,
      20_000,
    ),
    summaryTriggerMessages: integerValue(
      config,
      "MESSENGER_SUMMARY_TRIGGER_MESSAGES",
      12,
      4,
      100,
    ),
    linkTokenTtlMinutes: integerValue(
      config,
      "MESSENGER_LINK_TOKEN_TTL_MINUTES",
      15,
      10,
      30,
    ),
    linkTokenRateLimit: integerValue(
      config,
      "MESSENGER_LINK_TOKEN_RATE_LIMIT",
      3,
      1,
      10,
    ),
    frontendUrl: clean(config.get<string>("FRONTEND_URL")),
  };
}

function booleanValue(config: ConfigService, key: string) {
  return clean(config.get<string>(key))?.toLowerCase() === "true";
}

function integerValue(
  config: ConfigService,
  key: string,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const parsed = Number.parseInt(clean(config.get<string>(key)) ?? "", 10);
  return Number.isSafeInteger(parsed)
    ? Math.min(maximum, Math.max(minimum, parsed))
    : fallback;
}

function clean(value?: string) {
  const normalized = value?.trim();
  return normalized || undefined;
}
