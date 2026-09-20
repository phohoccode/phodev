import { Logger } from "@nestjs/common";
import { AuthController } from "../../src/auth/auth.controller";
import { AuthService } from "../../src/auth/auth.service";
import { GoogleOAuthFlowError } from "../../src/auth/google-oauth.error";

describe("Google OAuth provider failures", () => {
  const originalFetch = global.fetch;
  const config = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        GOOGLE_CLIENT_ID: "client-id",
        GOOGLE_CLIENT_SECRET: "client-secret",
        GOOGLE_CALLBACK_URL: "https://api.phodev.xyz/api/auth/google/callback",
      };
      return values[key];
    }),
  };

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("classifies an outbound network failure without retaining the OAuth code", async () => {
    global.fetch = jest.fn().mockRejectedValue(
      Object.assign(new TypeError("fetch failed"), {
        cause: { code: "EAI_AGAIN" },
      }),
    );
    const service = new AuthService(
      {} as never,
      {} as never,
      {} as never,
      config as never,
      {} as never,
    );

    const result = service.loginWithGoogle("sensitive-authorization-code");

    await expect(result).rejects.toMatchObject({
      name: "GoogleOAuthFlowError",
      stage: "token_exchange",
      networkCode: "EAI_AGAIN",
      originalError: expect.any(TypeError),
    });
    await expect(result).rejects.not.toHaveProperty(
      "message",
      expect.stringContaining("sensitive-authorization-code"),
    );
  });

  it("keeps only the safe status and error code from a rejected token exchange", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: "invalid_grant",
          error_description: "provider detail must not be retained",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );
    const service = new AuthService(
      {} as never,
      {} as never,
      {} as never,
      config as never,
      {} as never,
    );

    const result = service.loginWithGoogle("sensitive-authorization-code");

    await expect(result).rejects.toMatchObject({
      name: "GoogleOAuthFlowError",
      stage: "token_exchange",
      providerStatus: 400,
      providerCode: "invalid_grant",
    });
    await expect(result).rejects.not.toHaveProperty(
      "message",
      expect.stringContaining("provider detail must not be retained"),
    );
  });
});

describe("Google OAuth callback diagnostics", () => {
  const config = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        NODE_ENV: "production",
        FRONTEND_URL: "https://phodev.xyz",
        COOKIE_DOMAIN: ".phodev.xyz",
      };
      return values[key];
    }),
  };

  function responseMock() {
    return {
      cookie: jest.fn(),
      clearCookie: jest.fn(),
      redirect: jest.fn(),
    };
  }

  function requestMock(code = "authorization-code-must-not-be-logged") {
    return {
      id: "oauth-request-123",
      query: { code },
      header: jest.fn(),
    };
  }

  it("logs a safe network failure with its request ID and stage", async () => {
    const cause = Object.assign(
      new TypeError(
        "fetch failed code=authorization-code-secret client_secret=client-secret Bearer access-token",
      ),
      { cause: { code: "EAI_AGAIN" } },
    );
    const authService = {
      loginWithGoogle: jest
        .fn()
        .mockRejectedValue(
          new GoogleOAuthFlowError(
            "token_exchange",
            "Google token endpoint request failed",
            { networkCode: "EAI_AGAIN", cause },
          ),
        ),
    };
    const controller = new AuthController(
      authService as never,
      config as never,
      {} as never,
    );
    const response = responseMock();
    const errorLog = jest.spyOn(Logger.prototype, "error").mockImplementation();

    await controller.googleCallback(requestMock() as never, response as never);

    expect(response.redirect).toHaveBeenCalledWith(
      "https://phodev.xyz/login?google=failed",
    );
    const serialized = String(errorLog.mock.calls[0]?.[0]);
    const log = JSON.parse(serialized) as Record<string, unknown>;
    expect(log).toMatchObject({
      event: "google_oauth_callback_failed",
      requestId: "oauth-request-123",
      stage: "token_exchange",
      errorType: "TypeError",
      responseCode: "EAI_AGAIN",
    });
    expect(serialized).not.toContain("authorization-code-secret");
    expect(serialized).not.toContain("client-secret");
    expect(serialized).not.toContain("access-token");
    expect(serialized).not.toContain("authorization-code-must-not-be-logged");
    expect(serialized).toContain("[REDACTED]");
  });

  it("logs only the safe Google response status and error code", async () => {
    const authService = {
      loginWithGoogle: jest
        .fn()
        .mockRejectedValue(
          new GoogleOAuthFlowError(
            "token_exchange",
            "Google token endpoint rejected the request",
            { providerStatus: 400, providerCode: "invalid_grant" },
          ),
        ),
    };
    const controller = new AuthController(
      authService as never,
      config as never,
      {} as never,
    );
    const response = responseMock();
    const errorLog = jest.spyOn(Logger.prototype, "error").mockImplementation();

    await controller.googleCallback(requestMock() as never, response as never);

    const serialized = String(errorLog.mock.calls[0]?.[0]);
    expect(JSON.parse(serialized)).toMatchObject({
      requestId: "oauth-request-123",
      stage: "token_exchange",
      status: 400,
      responseCode: "invalid_grant",
    });
    expect(serialized).not.toContain("authorization-code-must-not-be-logged");
  });
});
