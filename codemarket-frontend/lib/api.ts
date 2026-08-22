import { API_BASE_URL } from './constants';

type RequestOptions = RequestInit & {
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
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
  return endpoint !== '/auth/refresh' && endpoint !== '/auth/login';
}

function isAccountBlockedMessage(message?: string) {
  return Boolean(message?.includes('bị khóa') || message === ACCOUNT_BLOCKED_MESSAGE);
}

function handleBlockedSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('codemarket_access_token');
  window.localStorage.removeItem('codemarket_refresh_token');
  void fetch(`${API_BASE_URL}/auth/logout`, {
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
  const { headers, ...rest } = options;

  const requestHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };

  let response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...rest,
    credentials: 'include',
    headers: requestHeaders,
  });

  if (response.status === 401 && shouldAttemptRefresh(endpoint)) {
    const refreshed = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }).then((res) => (res.ok ? res.json() : null));

      if (refreshed) {
        response = await fetch(`${API_BASE_URL}${endpoint}`, {
          ...rest,
          credentials: 'include',
          headers: requestHeaders,
        });
      }
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = data?.message ?? 'Request failed';
    if (response.status === 401 && isAccountBlockedMessage(message)) {
      handleBlockedSession();
    }
    throw new ApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}
