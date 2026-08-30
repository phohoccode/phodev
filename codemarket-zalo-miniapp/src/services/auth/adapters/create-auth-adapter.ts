import { DevAuthAdapter } from './dev-auth-adapter';
import type { AuthAdapter } from './auth-adapter';
import { ZaloAuthAdapter } from './zalo-auth-adapter';
import { isZaloRuntime } from '@/services/zalo/runtime';

export const DEV_AUTH_ENABLED =
  import.meta.env.DEV &&
  import.meta.env.VITE_ENABLE_DEV_AUTH === 'true' &&
  !isZaloRuntime();

export function createAuthAdapter(): AuthAdapter {
  return DEV_AUTH_ENABLED ? new DevAuthAdapter() : new ZaloAuthAdapter();
}
