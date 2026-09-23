import { PUBLIC_API_BASE_URL } from './constants';
import {
  isMaintenanceErrorResponse,
  getMaintenanceErrorContext,
  MAINTENANCE_MODE_CODE,
  MAINTENANCE_PATH,
  shouldRedirectToMaintenance,
} from './maintenance-paths';

type RequestOptions = RequestInit & {
  skipMaintenanceRedirect?: boolean;
};

function getApiBaseUrl() {
  if (typeof window === 'undefined') {
    const internalApiUrl = process.env.INTERNAL_API_URL?.trim();
    if (internalApiUrl) return internalApiUrl;
    throw new Error('INTERNAL_API_URL is required for server-side API requests.');
  }

  return PUBLIC_API_BASE_URL;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class MaintenanceModeError extends ApiError {
  constructor(
    message: string,
    public readonly mode: "HARD" | "READ_ONLY" | "PARTIAL" | "OFF",
    public readonly scope?: string,
  ) {
    super(message, 503, MAINTENANCE_MODE_CODE);
    this.name = 'MaintenanceModeError';
  }
}

type ApiErrorPayload = {
  message?: unknown;
  code?: unknown;
};

function getPayloadMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;

  const message = (payload as ApiErrorPayload).message;
  if (typeof message === 'string' && message.trim()) return message.trim();
  if (Array.isArray(message)) {
    const messages = message.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    );
    if (messages.length > 0) return messages.join(' ');
  }

  return undefined;
}

const TECHNICAL_ERROR_PATTERN =
  /p2028|p2024|prisma|database|mysql|postgres|sql|transaction|reconciliation|đối\s*soát|finalization|payment intent|payload|endpoint|worker|queue|econn|enotfound|etimedout|timeout|hết thời gian chờ|smtp|nodemailer|stack trace|internal server|máy chủ nội bộ|request failed|fetch failed|invalid payload|cannot read propert|undefined|null|typeerror|provider|payos|webhook|callback|signature|at \w+\s*\(/i;

const ENGLISH_ERROR_PATTERN =
  /\b(bad request|unauthorized|forbidden|not found|conflict|unprocessable entity|internal server error|internal error|system error|service unavailable|unknown error|something went wrong|error occurred|unexpected error|request error|operation failed|upload failed|download failed|failed to|unable to|already exists|is required|is missing|not owned|you cannot|you must|cannot|no longer available|before download)\b/i;

/**
 * Converts API failures into copy that is safe to show to an end user.
 * Raw messages are still available in the response payload for internal
 * diagnostics, but they must not leak database/provider details into the UI.
 */
export function getUserFacingApiMessage(
  status: number,
  payload?: unknown,
  fallback = 'Không thể hoàn tất thao tác lúc này. Vui lòng thử lại sau.',
): string {
  const message = getPayloadMessage(payload);
  const code =
    payload && typeof payload === 'object' && typeof (payload as ApiErrorPayload).code === 'string'
      ? (payload as ApiErrorPayload).code
      : undefined;

  if (code === 'MAINTENANCE_MODE') {
    return message && !TECHNICAL_ERROR_PATTERN.test(message) ? message : fallback;
  }

  if (message && !TECHNICAL_ERROR_PATTERN.test(message) && !ENGLISH_ERROR_PATTERN.test(message)) {
    return message;
  }

  switch (status) {
    case 0:
      return 'Không thể kết nối với hệ thống. Vui lòng kiểm tra kết nối và thử lại.';
    case 401:
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 403:
      return 'Bạn không có quyền thực hiện thao tác này.';
    case 404:
      return 'Không tìm thấy nội dung này.';
    case 409:
      return 'Dữ liệu đã thay đổi. Vui lòng tải lại trang rồi thử lại.';
    case 400:
    case 422:
      return 'Thông tin bạn nhập chưa hợp lệ. Vui lòng kiểm tra lại.';
    case 429:
      return 'Bạn đang thực hiện quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
    case 500:
    case 502:
    case 503:
    case 504:
      return fallback;
    default:
      return fallback;
  }
}

/**
 * Returns copy that is safe to show in a toast, dialog, or inline error.
 * ApiError messages have already gone through the response mapper; ordinary
 * Error instances are only reused when they contain a short, user-readable
 * message and no implementation/provider details.
 */
export function getUserFacingErrorMessage(
  error: unknown,
  fallback = 'Không thể hoàn tất thao tác lúc này. Vui lòng thử lại sau.',
): string {
  if (error instanceof MaintenanceModeError) return error.message;

  if (error instanceof ApiError) {
    return getUserFacingApiMessage(
      error.status,
      { message: error.message, code: error.code },
      fallback,
    );
  }

  if (error instanceof Error) {
    const message = error.message.trim();
    if (
      message &&
      !TECHNICAL_ERROR_PATTERN.test(message) &&
      !ENGLISH_ERROR_PATTERN.test(message)
    ) {
      return message;
    }
  }

  return fallback;
}

export function getMaintenanceModeError(
  status: number,
  payload: unknown,
  fallbackMessage = 'Hệ thống đang bảo trì. Vui lòng thử lại sau.',
  skipRedirect = false,
) {
  if (!isMaintenanceErrorResponse(status, payload)) return null;
  const message = getPayloadMessage(payload) ?? fallbackMessage;
  const safeMessage = TECHNICAL_ERROR_PATTERN.test(message) ? fallbackMessage : message;
  const context = getMaintenanceErrorContext(payload) ?? {
    mode: "HARD" as const,
    scope: undefined,
  };

  if (
    typeof window !== 'undefined' &&
    !skipRedirect &&
    context.mode === 'HARD' &&
    shouldRedirectToMaintenance(window.location.pathname)
  ) {
    window.location.assign(MAINTENANCE_PATH);
  }

  return new MaintenanceModeError(safeMessage, context.mode, context.scope);
}

export async function apiRequestOrNullOnNotFound<T>(
  request: () => Promise<T>,
): Promise<T | null> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

const ACCOUNT_BLOCKED_MESSAGE =
  'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.';

function shouldAttemptRefresh(endpoint: string) {
  const path = endpoint.split('?')[0];
  return !new Set([
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/verify-email',
    '/auth/resend-verification-email',
  ]).has(path);
}

export type RefreshSessionResult =
  'refreshed' | 'invalid_session' | 'infrastructure_failure';

let refreshPromise: Promise<RefreshSessionResult> | null = null;

export function refreshSession(): Promise<RefreshSessionResult> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = fetch(`${getApiBaseUrl()}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
    .then((response) => {
      if (response.ok) return 'refreshed' as const;
      if (response.status === 401 || response.status === 403) {
        return 'invalid_session' as const;
      }
      return 'infrastructure_failure' as const;
    })
    .catch(() => 'infrastructure_failure' as const)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

type AuthenticatedFetchOptions = { retryOn401?: boolean };

function requestPath(input: RequestInfo | URL) {
  if (typeof input === 'string') {
    try {
      return new URL(input, getApiBaseUrl()).pathname;
    } catch {
      return input.split('?')[0];
    }
  }
  if (input instanceof URL) return input.pathname;
  return input.url;
}

function isReplayableBody(body: BodyInit | null | undefined) {
  if (!body || typeof ReadableStream === 'undefined') return true;
  return !(body instanceof ReadableStream);
}

export async function authenticatedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: AuthenticatedFetchOptions = {},
): Promise<Response> {
  const retryOn401 = options.retryOn401 ?? true;
  const request = () => fetch(input, { ...init, credentials: 'include' });
  let response = await request();
  if (
    response.status === 401 &&
    retryOn401 &&
    shouldAttemptRefresh(requestPath(input)) &&
    isReplayableBody(init.body)
  ) {
    const refreshResult = await refreshSession();
    if (refreshResult === 'refreshed') {
      response = await request();
    } else if (refreshResult === 'infrastructure_failure') {
      // Preserve the distinction between an invalid credential and a
      // temporary refresh/DB outage. Callers must not log the user out or
      // present the original 401 as proof that the session is invalid.
      response = new Response(
        JSON.stringify({
          code: 'AUTH_REFRESH_UNAVAILABLE',
          message: 'Không thể làm mới phiên lúc này. Vui lòng thử lại sau.',
        }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }
  }
  return response;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (contentType.includes('json')) return response.json().catch(() => null);
  if (!contentType) {
    const text = await response.text().catch(() => '');
    if (text.trim().startsWith('{')) {
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function apiErrorFromResponse(
  response: Response,
  fallback: string,
  skipMaintenanceRedirect = false,
): Promise<ApiError> {
  const data = await parseResponseBody(response);
  const rawMessage = getPayloadMessage(data);
  const maintenanceError = getMaintenanceModeError(
    response.status,
    data,
    rawMessage ?? fallback,
    skipMaintenanceRedirect,
  );
  if (maintenanceError) return maintenanceError;
  if (response.status === 401 && isAccountBlockedMessage(rawMessage)) {
    handleBlockedSession();
  }
  const payloadCode =
    data && typeof data === 'object' && typeof (data as { code?: unknown }).code === 'string'
      ? (data as { code: string }).code
      : undefined;
  return new ApiError(
    getUserFacingApiMessage(response.status, data, fallback),
    response.status,
    payloadCode,
  );
}

function isAccountBlockedMessage(message?: string) {
  return Boolean(message?.includes('bị khóa') || message === ACCOUNT_BLOCKED_MESSAGE);
}

function handleBlockedSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('codemarket_access_token');
  window.localStorage.removeItem('codemarket_refresh_token');
  void fetch(`${getApiBaseUrl()}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }).finally(() => {
    if (!window.location.pathname.startsWith('/login')) {
      window.location.href = '/login?error=account_blocked';
    }
  });
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const { headers, skipMaintenanceRedirect = false, ...rest } = options;

  const requestHeaders = new Headers(headers);
  const isFormDataBody =
    typeof FormData !== 'undefined' && rest.body instanceof FormData;
  if (!isFormDataBody && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const response = await authenticatedFetch(`${getApiBaseUrl()}${endpoint}`, {
    ...rest,
    headers: requestHeaders,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const rawMessage = getPayloadMessage(data);
    const maintenanceError = getMaintenanceModeError(
      response.status,
      data,
      rawMessage ?? 'Hệ thống đang bảo trì. Vui lòng thử lại sau.',
      skipMaintenanceRedirect,
    );
    if (maintenanceError) throw maintenanceError;
    if (response.status === 401 && isAccountBlockedMessage(rawMessage)) {
      handleBlockedSession();
    }
    throw new ApiError(
      getUserFacingApiMessage(response.status, data),
      response.status,
      typeof data?.code === 'string' ? data.code : undefined,
    );
  }

  return response.json() as Promise<T>;
}
