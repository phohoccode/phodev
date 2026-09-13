import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  MESSENGER_PROFILE,
  MessengerProfileService,
} from "../../src/messenger/messenger-profile.service";
import { MESSENGER_STARTER_PAYLOADS } from "../../src/messenger/messenger-conversation-starters";

const PAGE_TOKEN = "test-page-access-token-that-must-not-be-logged";

function config(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    META_PAGE_ACCESS_TOKEN: PAGE_TOKEN,
    META_PAGE_ID: "page-1",
    META_GRAPH_API_VERSION: "v26.0",
    ...overrides,
  };
  return { get: (key: string) => values[key] } as ConfigService;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Messenger Profile setup", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("defines four localized Ice Breakers and a flat four-item menu", () => {
    expect(MESSENGER_PROFILE.ice_breakers).toEqual([
      {
        locale: "default",
        call_to_actions: [
          {
            question: "Tìm source code",
            payload: MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS,
          },
          {
            question: "Kiểm tra đơn hàng",
            payload: MESSENGER_STARTER_PAYLOADS.MY_ORDERS,
          },
          {
            question: "Hướng dẫn thanh toán",
            payload: MESSENGER_STARTER_PAYLOADS.PAYMENT_HELP,
          },
          {
            question: "Gặp nhân viên hỗ trợ",
            payload: MESSENGER_STARTER_PAYLOADS.HUMAN_SUPPORT,
          },
        ],
      },
    ]);
    expect(MESSENGER_PROFILE.persistent_menu[0].call_to_actions).toHaveLength(
      4,
    );
    expect(MESSENGER_PROFILE.get_started.payload).toBe(
      MESSENGER_STARTER_PAYLOADS.SEARCH_PRODUCTS,
    );
  });

  it("is safe to run repeatedly and sends the same complete profile", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: "page-1" }))
      .mockResolvedValueOnce(jsonResponse({ result: "success" }))
      .mockResolvedValueOnce(jsonResponse({ id: "page-1" }))
      .mockResolvedValueOnce(jsonResponse({ result: "success" }));
    global.fetch = fetchMock as typeof fetch;
    const service = new MessengerProfileService(config());

    await expect(service.setup()).resolves.toEqual({ result: "success" });
    await expect(service.setup()).resolves.toEqual({ result: "success" });

    const profileRequests = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith("/me/messenger_profile"),
    );
    expect(profileRequests).toHaveLength(2);
    expect(profileRequests[0][1]).toEqual(
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(MESSENGER_PROFILE),
      }),
    );
    expect(profileRequests[1][1]).toEqual(profileRequests[0][1]);
  });

  it("stops before updating when the token belongs to another Page", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue(jsonResponse({ id: "different-page" }));
    global.fetch = fetchMock as typeof fetch;
    const service = new MessengerProfileService(config());

    await expect(service.setup()).rejects.toThrow(
      "Messenger Page token does not match META_PAGE_ID",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("resets only the profile fields managed by this command", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ id: "page-1" }))
      .mockResolvedValueOnce(jsonResponse({ result: "success" }));
    global.fetch = fetchMock as typeof fetch;
    const service = new MessengerProfileService(config());

    await expect(service.reset()).resolves.toEqual({ result: "success" });

    expect(fetchMock.mock.calls[1][1]).toEqual(
      expect.objectContaining({
        method: "DELETE",
        body: JSON.stringify({
          fields: ["get_started", "ice_breakers", "persistent_menu"],
        }),
      }),
    );
  });

  it("logs only sanitized Meta error fields", async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            message: `Rejected token ${PAGE_TOKEN}`,
            code: 190,
            error_subcode: 463,
            fbtrace_id: "trace-123",
          },
        },
        400,
      ),
    );
    global.fetch = fetchMock as typeof fetch;
    const errorLog = jest.spyOn(Logger.prototype, "error").mockImplementation();
    const service = new MessengerProfileService(config());

    await expect(service.setup()).rejects.toThrow(
      "Meta Messenger Profile API request failed",
    );

    const logged = errorLog.mock.calls.flat().join(" ");
    expect(logged).toContain('"status":400');
    expect(logged).toContain('"metaCode":190');
    expect(logged).toContain('"metaSubcode":463');
    expect(logged).toContain('"traceId":"trace-123"');
    expect(logged).not.toContain(PAGE_TOKEN);
    expect(logged).not.toContain("Authorization");
  });
});
