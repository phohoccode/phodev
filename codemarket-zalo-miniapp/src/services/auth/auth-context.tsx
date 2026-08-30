import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/services/api';
import { ApiError, userFacingErrorMessage } from '@/services/api/errors';
import { LoadingState } from '@/components/feedback';
import { getCurrentUser, linkZaloAccount, loginWithZalo, logoutCodeMarketSession, refreshCodeMarketSession } from './auth-client';
import { authStorage } from './storage';
import type { AuthState, MiniAppUser } from './types';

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
  const [state, setState] = useState<AuthState>('INITIALIZING');
  const [user, setUser] = useState<MiniAppUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingZaloToken, setPendingZaloToken] = useState<string | null>(null);

  const saveSession = useCallback((session: { accessToken: string; refreshToken: string; user: MiniAppUser }) => {
    authStorage.setTokens(session.accessToken, session.refreshToken);
    setUser(session.user);
    setError(null);
    setState('AUTHENTICATED');
  }, []);

  const refresh = useCallback(async (): Promise<boolean> => {
    const refreshToken = authStorage.getRefreshToken();
    if (!refreshToken) return false;
    try {
      const session = await refreshCodeMarketSession(refreshToken);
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
    setUser(null);
    setState('UNAUTHENTICATED');
  }, []);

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
        const currentUser = await getCurrentUser();
        if (active) {
          setUser(currentUser);
          setState('AUTHENTICATED');
        }
      } catch (cause) {
        // apiClient already performs the single-flight refresh for an expired access token.
        // Do not issue a second refresh from startup; preserve the session on transient errors.
        if (active) {
          if (authStorage.getAccessToken()) {
            setError(userFacingErrorMessage(cause));
            setState('ERROR');
          } else {
            setState('UNAUTHENTICATED');
          }
        }
      }
    };
    void initialize();
    return () => { active = false; };
  }, [refresh]);

  const login = useCallback(async () => {
    setState('AUTHENTICATING');
    setError(null);
    try {
      const session = await loginWithZalo();
      saveSession(session);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'ACCOUNT_LINK_REQUIRED') {
        try {
          const { getAccessToken } = await import('zmp-sdk');
          setPendingZaloToken((await getAccessToken()).trim());
        } catch {
          setPendingZaloToken(null);
        }
        setState('LINK_REQUIRED');
        setError('Zalo chưa được liên kết. Hãy nhập thông tin tài khoản CodeMarket để liên kết an toàn.');
      } else {
        setState('ERROR');
        setError(userFacingErrorMessage(cause));
      }
    }
  }, [saveSession]);

  const linkAccount = useCallback(async (email: string, password: string) => {
    if (!pendingZaloToken) {
      setState('ERROR');
      setError('Phiên xác thực Zalo đã hết. Vui lòng thử lại.');
      return;
    }
    setState('AUTHENTICATING');
    try {
      const session = await linkZaloAccount(pendingZaloToken, email, password);
      setPendingZaloToken(null);
      saveSession(session);
    } catch (cause) {
      setState('LINK_REQUIRED');
      setError(userFacingErrorMessage(cause));
    }
  }, [pendingZaloToken, saveSession]);

  const logout = useCallback(async () => {
    const refreshToken = authStorage.getRefreshToken();
    authStorage.clear();
    setUser(null);
    setState('UNAUTHENTICATED');
    if (refreshToken) await logoutCodeMarketSession(refreshToken).catch(() => undefined);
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
