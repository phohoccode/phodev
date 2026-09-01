export type ApiErrorKind =
  | "network"
  | "timeout"
  | "http"
  | "invalid_response"
  | "unexpected";

export interface ApiErrorPayload {
  success?: false;
  statusCode?: number;
  code?: string;
  message?: string | string[];
  path?: string;
  timestamp?: string;
  maintenance?: Record<string, unknown>;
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
