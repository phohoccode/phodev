import { API_BASE_URL } from './constants';

type RequestOptions = RequestInit & {
};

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

  if (response.status === 401 && endpoint !== '/auth/refresh') {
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
    throw new Error(data?.message ?? 'Request failed');
  }

  return response.json() as Promise<T>;
}
