import type { ApiErrorKind, ApiErrorPayload } from "@/types/api";

const fallbackMessages: Record<ApiErrorKind, string> = {
  network: "Không thể kết nối đến máy chủ. Vui lòng thử lại.",
  timeout: "Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại.",
  http: "Đã xảy ra lỗi. Vui lòng thử lại.",
  invalid_response: "Dữ liệu trả về không hợp lệ. Vui lòng thử lại.",
  unexpected: "Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.",
};

const userFacingFallbacks = {
  auth: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  permission: "Bạn không có quyền thực hiện thao tác này.",
  notFound: "Không tìm thấy dữ liệu yêu cầu.",
  conflict: "Dữ liệu đã tồn tại hoặc bị trùng.",
  rateLimit: "Bạn thao tác quá nhanh. Vui lòng thử lại sau.",
  server: "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.",
} as const;

const technicalMessageIndicators = [
  "p2028",
  "p2024",
  "prisma",
  "sql",
  "stack",
  "exception",
  "jwt",
  "token",
  "r2",
  "s3",
  "no such key",
  "access denied",
  "storage",
  "database",
  "transaction",
  "reconciliation",
  "finalization",
  "payment intent",
  "payload",
  "endpoint",
  "worker",
  "queue",
  "connection pool",
  "webhook",
  "callback",
  "foreign key",
  "unique constraint",
  "econn",
  "err_",
  "failed to fetch",
  "network error",
  "api key",
  "secret",
  "credential",
  "signature",
  "request body",
  "response body",
  "provider error",
  "provider exception",
  "provider response",
  "payos error",
  "payos exception",
  "payos api",
  "payos key",
  "payos response",
  "payos request",
] as const;

export type UserFacingErrorKind =
  | "business"
  | "validation"
  | "auth"
  | "permission"
  | "resource"
  | "network"
  | "server"
  | "provider"
  | "unknown";

export interface NormalizedApiError {
  status?: number;
  code?: string;
  message: string;
  messages: string[];
  kind: UserFacingErrorKind;
  safeToDisplay: boolean;
}

function hasVietnamese(value: string): boolean {
  return /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i.test(
    value,
  );
}

function isSafeBackendMessage(value: string): boolean {
  const message = value.trim();
  const normalized = message.toLowerCase();
  return (
    message.length > 0 &&
    message.length <= 500 &&
    !/[\u0000-\u001f\u007f]/u.test(message) &&
    hasVietnamese(message) &&
    !technicalMessageIndicators.some((indicator) =>
      normalized.includes(indicator),
    ) &&
    !/\b(?:must|should|stack trace|failed to|undefined|null)\b/i.test(
      message,
    ) &&
    !/https?:\/\/|[A-Za-z]:\\/u.test(message)
  );
}

function extractMessages(input: string | string[] | undefined): string[] {
  const values = Array.isArray(input) ? input : input ? [input] : [];
  return Array.from(
    new Set(
      values
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter(isSafeBackendMessage),
    ),
  );
}

function statusFallback(status: number | undefined): string {
  if (status === 401) return userFacingFallbacks.auth;
  if (status === 403) return userFacingFallbacks.permission;
  if (status === 404) return userFacingFallbacks.notFound;
  if (status === 409) return userFacingFallbacks.conflict;
  if (status === 429) return userFacingFallbacks.rateLimit;
  if (status !== undefined && status >= 500) return userFacingFallbacks.server;
  return fallbackMessages.http;
}

function statusKind(status: number | undefined): UserFacingErrorKind {
  if (status === 401) return "auth";
  if (status === 403) return "permission";
  if (status === 404) return "resource";
  if (status === 429) return "server";
  if (status !== undefined && status >= 500) return "server";
  return "business";
}

function isProviderCode(code: string | undefined): boolean {
  return /PAYOS|PROVIDER|PAYMENT_GATEWAY/i.test(code ?? "");
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly code?: string;
  readonly details?: unknown;
  readonly messages: string[];
  readonly authEndpoint: boolean;

  constructor(
    message: string,
    options: {
      kind: ApiErrorKind;
      status?: number;
      code?: string;
      details?: unknown;
      messages?: string[];
      authEndpoint?: boolean;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.kind = options.kind;
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.messages = options.messages ?? (message ? [message] : []);
    this.authEndpoint = options.authEndpoint ?? false;
  }
}

export function apiErrorFromPayload(
  status: number,
  payload: ApiErrorPayload | undefined,
  options: { authEndpoint?: boolean } = {},
): ApiError {
  const messages = extractMessages(payload?.message);
  const message =
    options.authEndpoint && status === 401
      ? (messages[0] ?? statusFallback(status))
      : payload?.code === "MAINTENANCE_MODE"
        ? (messages[0] ?? statusFallback(status))
        : status >= 500 && status !== 429
          ? statusFallback(status)
          : (messages[0] ?? statusFallback(status));

  return new ApiError(message, {
    kind: "http",
    status,
    code: payload?.code,
    details: payload,
    messages,
    authEndpoint: options.authEndpoint,
  });
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (!(error instanceof ApiError)) {
    return {
      message: fallbackMessages.unexpected,
      messages: [],
      kind: "unknown",
      safeToDisplay: false,
    };
  }

  if (error.status === 401 && !error.authEndpoint) {
    return {
      status: error.status,
      code: error.code,
      message: userFacingFallbacks.auth,
      messages: [],
      kind: "auth",
      safeToDisplay: false,
    };
  }

  if (error.status === 429) {
    const rateLimitMessage = error.messages[0];
    return {
      status: error.status,
      code: error.code,
      message: rateLimitMessage ?? userFacingFallbacks.rateLimit,
      messages: rateLimitMessage ? [rateLimitMessage] : [],
      kind: "server",
      safeToDisplay: Boolean(rateLimitMessage),
    };
  }

  if (error.status !== undefined && error.status >= 500) {
    const isMaintenance = error.code === "MAINTENANCE_MODE";
    return {
      status: error.status,
      code: error.code,
      message: isMaintenance
        ? (error.messages[0] ?? userFacingFallbacks.server)
        : userFacingFallbacks.server,
      messages: isMaintenance ? error.messages : [],
      kind: isMaintenance
        ? "business"
        : isProviderCode(error.code)
          ? "provider"
          : "server",
      safeToDisplay: isMaintenance && Boolean(error.messages.length),
    };
  }

  if (error.kind === "network" || error.kind === "timeout") {
    return {
      status: error.status,
      code: error.code,
      message:
        error.kind === "timeout"
          ? fallbackMessages.timeout
          : fallbackMessages.network,
      messages: [],
      kind: "network",
      safeToDisplay: false,
    };
  }

  if (error.kind === "invalid_response") {
    return {
      status: error.status,
      code: error.code,
      message: fallbackMessages.invalid_response,
      messages: [],
      kind: "server",
      safeToDisplay: false,
    };
  }

  if (
    error.kind === "unexpected" &&
    ["ZALO_AUTH_FAILED", "DEV_AUTH_UNSUPPORTED"].includes(error.code ?? "") &&
    isSafeBackendMessage(error.message)
  ) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      messages: [error.message],
      kind: "auth",
      safeToDisplay: true,
    };
  }

  const messages = error.messages.filter(isSafeBackendMessage);
  const providerError = isProviderCode(error.code);
  if (error.kind === "unexpected") {
    return {
      status: error.status,
      code: error.code,
      message: fallbackMessages.unexpected,
      messages: [],
      kind: providerError ? "provider" : "unknown",
      safeToDisplay: false,
    };
  }
  return {
    status: error.status,
    code: error.code,
    message: messages[0] ?? statusFallback(error.status),
    messages,
    kind:
      error.status === 422
        ? "validation"
        : providerError
          ? "provider"
          : statusKind(error.status),
    safeToDisplay: messages.length > 0 && !providerError,
  };
}

export function getUserFacingErrorMessage(
  error: unknown,
  fallback?: string,
): string {
  const normalized = normalizeApiError(error);
  if (normalized.status === 429) return normalized.message;
  return normalized.safeToDisplay
    ? normalized.message
    : (fallback ?? normalized.message);
}

export function isAuthError(error: unknown): boolean {
  return normalizeApiError(error).kind === "auth";
}

export { fallbackMessages, userFacingFallbacks };
