export type ApiErrorKind =
  | "network"
  | "timeout"
  | "http"
  | "invalid_response"
  | "unexpected";

export interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: unknown;
  [key: string]: unknown;
}

export interface ApiRequestOptions extends Omit<RequestInit, "body" | "method"> {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  timeoutMs?: number;
}

export interface AuthSessionProvider {
  getAccessToken: () => string | undefined | Promise<string | undefined>;
  refresh: () => Promise<boolean>;
  onSessionExpired?: () => void;
}
