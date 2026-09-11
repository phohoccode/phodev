import { ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export const DEFAULT_META_GRAPH_API_VERSION = "v26.0";
export const MESSENGER_SEND_TIMEOUT_MS = 5_000;
export const MESSENGER_DEDUPE_TTL_MS = 5 * 60 * 1_000;

export type MessengerConfig = {
  appSecret?: string;
  verifyToken?: string;
  pageAccessToken?: string;
  pageId?: string;
  graphApiVersion: string;
  testReplyEnabled: boolean;
  aiEnabled: boolean;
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
  };
}

function clean(value?: string) {
  const normalized = value?.trim();
  return normalized || undefined;
}
