import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  getMessengerConfig,
  MESSENGER_SEND_TIMEOUT_MS,
} from "./messenger.config";
import {
  MESSENGER_STARTER_PAYLOADS,
  MESSENGER_STARTERS,
  type MessengerStarterPayload,
} from "./messenger-conversation-starters";

type MetaErrorPayload = {
  error?: {
    code?: unknown;
    error_subcode?: unknown;
    fbtrace_id?: unknown;
  };
};

type MetaPageIdentity = {
  id?: unknown;
};

type MetaProfileResponse = {
  result?: unknown;
};

const MESSENGER_PROFILE_FIELDS = [
  "get_started",
  "ice_breakers",
  "persistent_menu",
] as const;

export const MESSENGER_PROFILE = {
  get_started: {
    payload: MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS,
  },
  ice_breakers: [
    {
      locale: "default",
      call_to_actions: starterActions([
        MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS,
        MESSENGER_STARTER_PAYLOADS.MY_ORDERS,
        MESSENGER_STARTER_PAYLOADS.PAYMENT_HELP,
        MESSENGER_STARTER_PAYLOADS.HUMAN_SUPPORT,
      ]),
    },
  ],
  persistent_menu: [
    {
      locale: "default",
      composer_input_disabled: false,
      call_to_actions: [
        postback("Tìm source code", MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS),
        postback("Đơn hàng của tôi", MESSENGER_STARTER_PAYLOADS.MY_ORDERS),
        postback(
          "Chính sách & hỗ trợ",
          MESSENGER_STARTER_PAYLOADS.PAYMENT_HELP,
        ),
        postback("Gặp nhân viên", MESSENGER_STARTER_PAYLOADS.HUMAN_SUPPORT),
      ],
    },
  ],
} as const;

@Injectable()
export class MessengerProfileService {
  private readonly logger = new Logger(MessengerProfileService.name);

  constructor(private readonly configService: ConfigService) {}

  async setup() {
    const { config, baseUrl, pageAccessToken } = await this.verifiedConfig();

    const response = await this.request<MetaProfileResponse>(
      `${baseUrl}/me/messenger_profile`,
      pageAccessToken,
      "setup_profile",
      MESSENGER_PROFILE,
      "POST",
    );
    if (response.result !== "success") {
      this.logger.error(
        JSON.stringify({
          event: "messenger_profile_setup_invalid_response",
          status: 200,
          metaCode: null,
          metaSubcode: null,
          traceId: null,
        }),
      );
      throw new BadGatewayException(
        "Meta Messenger Profile API returned an invalid response",
      );
    }

    this.logger.log(
      JSON.stringify({
        event: "messenger_profile_setup_succeeded",
        pageId: config.pageId,
        graphApiVersion: config.graphApiVersion,
        result: response.result,
      }),
    );
    return response;
  }

  async reset() {
    const { config, baseUrl, pageAccessToken } = await this.verifiedConfig();
    const response = await this.request<MetaProfileResponse>(
      `${baseUrl}/me/messenger_profile`,
      pageAccessToken,
      "reset_profile",
      { fields: MESSENGER_PROFILE_FIELDS },
      "DELETE",
    );
    if (response.result !== "success") {
      throw new BadGatewayException(
        "Meta Messenger Profile API returned an invalid response",
      );
    }
    this.logger.log(
      JSON.stringify({
        event: "messenger_profile_reset_succeeded",
        pageId: config.pageId,
        graphApiVersion: config.graphApiVersion,
      }),
    );
    return response;
  }

  private async verifiedConfig() {
    const config = getMessengerConfig(this.configService);
    const pageAccessToken = config.pageAccessToken;
    const pageId = config.pageId;
    if (!pageAccessToken || !pageId) {
      throw new ServiceUnavailableException(
        "Messenger Page token and Page ID are required for profile setup",
      );
    }

    const baseUrl = `https://graph.facebook.com/${config.graphApiVersion}`;
    const identity = await this.request<MetaPageIdentity>(
      `${baseUrl}/me?fields=id`,
      pageAccessToken,
      "verify_page",
    );
    if (identity.id !== pageId) {
      this.logger.error(
        JSON.stringify({
          event: "messenger_profile_page_mismatch",
          configuredPageId: pageId,
          tokenPageId: typeof identity.id === "string" ? identity.id : null,
        }),
      );
      throw new ServiceUnavailableException(
        "Messenger Page token does not match META_PAGE_ID",
      );
    }
    return { config, baseUrl, pageAccessToken };
  }

  private async request<T>(
    url: string,
    pageAccessToken: string,
    operation: "verify_page" | "setup_profile" | "reset_profile",
    body?: unknown,
    method: "GET" | "POST" | "DELETE" = body ? "POST" : "GET",
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      MESSENGER_SEND_TIMEOUT_MS,
    );

    try {
      const response = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${pageAccessToken}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as
        | (T & MetaErrorPayload)
        | null;
      if (!response.ok || !payload) {
        const metaError = payload?.error;
        this.logger.error(
          JSON.stringify({
            event: "messenger_profile_api_failed",
            operation,
            status: response.status,
            metaCode: numberValue(metaError?.code),
            metaSubcode: numberValue(metaError?.error_subcode),
            traceId: stringValue(metaError?.fbtrace_id),
          }),
        );
        throw new BadGatewayException(
          "Meta Messenger Profile API request failed",
        );
      }
      return payload;
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      this.logger.error(
        JSON.stringify({
          event: "messenger_profile_api_failed",
          operation,
          status: null,
          metaCode: null,
          metaSubcode: null,
          traceId: null,
          reason: error instanceof Error ? error.name : "unknown_error",
        }),
      );
      throw new BadGatewayException(
        "Meta Messenger Profile API request failed",
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

function starterActions(payloads: MessengerStarterPayload[]) {
  return payloads.map((payload) => ({
    question: MESSENGER_STARTERS[payload].question,
    payload,
  }));
}

function postback(title: string, payload: MessengerStarterPayload) {
  return { type: "postback" as const, title, payload };
}

function numberValue(value: unknown) {
  return typeof value === "number" ? value : null;
}

function stringValue(value: unknown) {
  return typeof value === "string" && value ? value : null;
}
