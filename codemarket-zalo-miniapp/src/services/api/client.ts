import { getApiBaseUrl } from "@/config/env";
import type {
  ApiErrorPayload,
  ApiRequestOptions,
  AuthSessionProvider,
} from "@/types/api";
import { ApiError, apiErrorFromPayload, fallbackMessages } from "./errors";

type AuthHeadersResolver = () => HeadersInit | Promise<HeadersInit>;

const DEFAULT_TIMEOUT_MS = 15_000;

const isAuthEndpoint = (path: string): boolean =>
  /^\/?auth\/(login|register|refresh|logout|dev-login|forgot-password|reset-password|verify-email|resend-verification-email|zalo\/)/.test(
    path.replace(/^\//, ""),
  );

function buildUrl(
  baseUrl: string,
  path: string,
  query?: ApiRequestOptions["query"],
): string {
  const url = new URL(`${baseUrl}/${path.replace(/^\/+/, "")}`);
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null)
      url.searchParams.set(key, String(value));
  });
  return url.toString();
}

async function readJson(
  response: Response,
): Promise<ApiErrorPayload | undefined> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return undefined;
  try {
    const parsed: unknown = await response.json();
    return parsed && typeof parsed === "object"
      ? (parsed as ApiErrorPayload)
      : undefined;
  } catch {
    return undefined;
  }
}

export class ApiClient {
  private authHeadersResolver?: AuthHeadersResolver;
  private authSessionProvider?: AuthSessionProvider;
  private refreshPromise?: Promise<boolean>;

  setAuthHeadersResolver(resolver: AuthHeadersResolver | undefined): void {
    this.authHeadersResolver = resolver;
  }

  setAuthSessionProvider(provider: AuthSessionProvider | undefined): void {
    this.authSessionProvider = provider;
  }

  private refreshSession(provider: AuthSessionProvider): Promise<boolean> {
    if (!this.refreshPromise) {
      const refreshPromise = provider.refresh();
      this.refreshPromise = refreshPromise.then(
        (result) => {
          this.refreshPromise = undefined;
          return result;
        },
        (error) => {
          this.refreshPromise = undefined;
          throw error;
        },
      );
    }
    return this.refreshPromise as Promise<boolean>;
  }

  private async requestResponse(
    path: string,
    options: ApiRequestOptions = {},
    hasRetried = false,
  ): Promise<Response> {
    const baseUrl = getApiBaseUrl();
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    const callerSignal = options.signal;
    const abortFromCaller = () => controller.abort();
    callerSignal?.addEventListener("abort", abortFromCaller, { once: true });

    try {
      const {
        body,
        method,
        query,
        timeoutMs: _timeoutMs,
        signal: _signal,
        ...requestInit
      } = options;
      const headers = new Headers(options.headers);
      headers.set("Accept", "application/json");
      if (body !== undefined) headers.set("Content-Type", "application/json");
      let authHeaders: HeadersInit | undefined;
      let accessToken: string | undefined;
      if (this.authHeadersResolver) {
        authHeaders = await this.authHeadersResolver();
      } else if (this.authSessionProvider) {
        accessToken = await this.authSessionProvider.getAccessToken();
        authHeaders = accessToken
          ? { Authorization: `Bearer ${accessToken}` }
          : undefined;
      }
      if (authHeaders)
        new Headers(authHeaders).forEach((value, key) =>
          headers.set(key, value),
        );

      const requestBody =
        body instanceof FormData
          ? body
          : body === undefined
            ? undefined
            : JSON.stringify(body);
      if (body instanceof FormData) headers.delete("Content-Type");
      const response = await fetch(buildUrl(baseUrl, path, query), {
        ...requestInit,
        method: method ?? "GET",
        headers,
        body: requestBody as BodyInit | null | undefined,
        credentials: options.credentials ?? "omit",
        signal: controller.signal,
      });

      if (
        response.status === 401 &&
        accessToken &&
        !hasRetried &&
        this.authSessionProvider &&
        !isAuthEndpoint(path)
      ) {
        const refreshed = await this.refreshSession(this.authSessionProvider);
        if (callerSignal?.aborted) {
          throw new ApiError("Yêu cầu đã bị hủy.", { kind: "network" });
        }
        if (refreshed) return this.requestResponse(path, options, true);
        this.authSessionProvider.onSessionExpired?.();
      }
      return response;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (callerSignal?.aborted) {
        throw new ApiError("Yêu cầu đã bị hủy.", { kind: "network" });
      }
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new ApiError(fallbackMessages.timeout, { kind: "timeout" });
      }
      if (error instanceof TypeError) {
        throw new ApiError(fallbackMessages.network, { kind: "network" });
      }
      throw new ApiError(fallbackMessages.unexpected, { kind: "unexpected" });
    } finally {
      globalThis.clearTimeout(timeout);
      callerSignal?.removeEventListener("abort", abortFromCaller);
    }
  }

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const response = await this.requestResponse(path, options);
    if (!response.ok) {
      throw apiErrorFromPayload(response.status, await readJson(response), {
        authEndpoint: isAuthEndpoint(path),
      });
    }
    if (response.status === 204) return undefined as T;
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new ApiError(fallbackMessages.invalid_response, {
        kind: "invalid_response",
        status: response.status,
      });
    }
    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError(fallbackMessages.invalid_response, {
        kind: "invalid_response",
        status: response.status,
      });
    }
  }

  async requestBlob(
    path: string,
    options: Omit<ApiRequestOptions, "body" | "method"> = {},
  ): Promise<Blob> {
    const response = await this.requestResponse(path, {
      ...options,
      method: "GET",
    });
    if (!response.ok) {
      throw apiErrorFromPayload(response.status, await readJson(response), {
        authEndpoint: isAuthEndpoint(path),
      });
    }
    try {
      return await response.blob();
    } catch {
      throw new ApiError(fallbackMessages.invalid_response, {
        kind: "invalid_response",
        status: response.status,
      });
    }
  }

  postForm<T>(
    path: string,
    body: FormData,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  get<T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "GET" });
  }

  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "POST", body });
  }

  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "PATCH", body });
  }

  delete<T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ): Promise<T> {
    return this.request<T>(path, { ...options, method: "DELETE" });
  }
}

export const apiClient = new ApiClient();
