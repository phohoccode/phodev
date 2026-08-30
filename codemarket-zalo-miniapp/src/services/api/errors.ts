import type { ApiErrorKind, ApiErrorPayload } from "@/types/api";

const fallbackMessages: Record<ApiErrorKind, string> = {
  network: "Không thể kết nối. Vui lòng kiểm tra mạng và thử lại.",
  timeout: "Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại.",
  http: "Đã có lỗi xảy ra. Vui lòng thử lại sau.",
  invalid_response: "Dữ liệu trả về không hợp lệ. Vui lòng thử lại.",
  unexpected: "Đã có lỗi không mong muốn. Vui lòng thử lại.",
};

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    options: {
      kind: ApiErrorKind;
      status?: number;
      code?: string;
      details?: unknown;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.kind = options.kind;
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
  }
}

export function userFacingErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Đã có lỗi không mong muốn. Vui lòng thử lại.";
}

export function apiErrorFromPayload(
  status: number,
  payload: ApiErrorPayload | undefined,
): ApiError {
  const kind: ApiErrorKind = "http";
  const message = typeof payload?.message === "string" && payload.message.trim().length > 0
    ? payload.message.trim()
    : fallbackMessages[kind];
  return new ApiError(message, {
    kind,
    status,
    code: payload?.code,
    details: payload,
  });
}

export { fallbackMessages };
