import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient } from '@/services/api';
import { ApiError, getUserFacingErrorMessage } from '@/services/api/errors';
import { LoadingState, SNACKBAR_MESSAGES, useAppSnackbar } from '@/components/feedback';
import { createAuthAdapter } from './adapters';
import { authStorage } from './storage';
import type { AuthState, MiniAppUser } from './types';
import { clearCartCache } from '@/services/cart';
import { clearAttempt } from '@/services/checkout/attempt';

const authAdapter = createAuthAdapter();

interface AuthContextValue {
  state: AuthState;
  user: MiniAppUser | null;
  error: string | null;
  login: () => Promise<void>;
  linkAccount: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function MiniAppAuthProvider({ children }: React.PropsWithChildren) {
  const { showError } = useAppSnackbar();
  const sessionExpiryNoticeShown = useRef(false);
  const [state, setState] = useState<AuthState>('INITIALIZING');
  const [user, setUser] = useState<MiniAppUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveSession = useCallback((session: { accessToken: string; refreshToken: string; user: MiniAppUser }) => {
    authStorage.setTokens(session.accessToken, session.refreshToken);
    setUser(session.user);
    setError(null);
    setState('AUTHENTICATED');
    sessionExpiryNoticeShown.current = false;
  }, []);

  const refresh = useCallback(async (): Promise<boolean> => {
    const refreshToken = authStorage.getRefreshToken();
    if (!refreshToken) return false;
    try {
      const session = await authAdapter.refresh(refreshToken);
      saveSession(session);
      return true;
    } catch {
      authStorage.clear();
      setUser(null);
      setState('UNAUTHENTICATED');
      return false;
    }
  }, [saveSession]);

  const invalidateSession = useCallback(() => {
    authStorage.clear();
    clearCartCache();
    clearAttempt();
    setUser(null);
    setState('UNAUTHENTICATED');
    if (!sessionExpiryNoticeShown.current) {
      sessionExpiryNoticeShown.current = true;
      showError(SNACKBAR_MESSAGES.sessionExpired, {
        dedupeKey: 'auth:session-expired',
        dedupeWindowMs: 5000,
      });
    }
  }, [showError]);

  useEffect(() => {
    apiClient.setAuthSessionProvider({
      getAccessToken: authStorage.getAccessToken,
      refresh,
      onSessionExpired: invalidateSession,
    });
    return () => apiClient.setAuthSessionProvider(undefined);
  }, [invalidateSession, refresh]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      const accessToken = authStorage.getAccessToken();
      if (!accessToken) {
        if (active) setState('UNAUTHENTICATED');
        return;
      }
      try {
        const currentUser = await authAdapter.getCurrentUser();
        if (active) {
          setUser(currentUser);
          setState('AUTHENTICATED');
        }
      } catch (cause) {
        // apiClient already performs the single-flight refresh for an expired access token.
        if (active) {
          if (authStorage.getAccessToken()) {
            setError(
              getUserFacingErrorMessage(
                cause,
                'Không thể kiểm tra phiên đăng nhập. Vui lòng thử lại.',
              ),
            );
            setState('ERROR');
          } else {
            setState('UNAUTHENTICATED');
          }
        }
      }
    };
    void initialize();
    return () => { active = false; };
  }, []);

  const login = useCallback(async () => {
    setState('AUTHENTICATING');
    setError(null);
    try {
      const session = await authAdapter.login();
      saveSession(session);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_LINK_REQUIRED') {
        setState('LINK_REQUIRED');
        setError('Zalo chưa được liên kết. Hãy nhập thông tin tài khoản CodeMarket để liên kết an toàn.');
      } else {
        setState('ERROR');
        setError(
          getUserFacingErrorMessage(cause, 'Không thể đăng nhập. Vui lòng thử lại.'),
        );
      }
    }
  }, [saveSession]);

  const linkAccount = useCallback(async (email: string, password: string) => {
    try {
      const session = await authAdapter.linkAccount(email, password);
      saveSession(session);
    } catch (cause) {
      setState('LINK_REQUIRED');
      setError(
        getUserFacingErrorMessage(
          cause,
          'Không thể liên kết tài khoản. Vui lòng thử lại.',
        ),
      );
      throw cause;
    }
  }, [saveSession]);

  const logout = useCallback(async () => {
    const refreshToken = authStorage.getRefreshToken();
    authStorage.clear();
    clearCartCache();
    clearAttempt();
    setUser(null);
    setState('UNAUTHENTICATED');
    if (refreshToken) await authAdapter.logout(refreshToken).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ state, user, error, login, linkAccount, logout, refresh }), [error, linkAccount, login, logout, refresh, state, user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useMiniAppAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useMiniAppAuth must be used inside MiniAppAuthProvider');
  return value;
}

export function AuthInitializing() { return <LoadingState label="Đang kiểm tra phiên đăng nhập..." />; }
