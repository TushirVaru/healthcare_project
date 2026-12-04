import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { AuthSessionData, UserProfile } from '@healthcare/contracts';
import { apiRequest, registerApiAuthBridge } from '@/api/client';
import { authReducer, INITIAL_AUTH_STATE, type AuthSessionState } from './reducers';

const REFRESH_TOKEN_KEY = 'healthcare_refresh_token';

async function getStoredRefreshToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return globalThis.localStorage?.getItem(REFRESH_TOKEN_KEY) ?? null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

async function setStoredRefreshToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.setItem(REFRESH_TOKEN_KEY, token);
    } catch {
      // Ignore web storage restrictions
    }
    return;
  }
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

async function clearStoredRefreshToken(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      globalThis.localStorage?.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      // Ignore web storage restrictions
    }
    return;
  }
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
}

interface AuthContextValue {
  session: AuthSessionState | null;
  currentUser: UserProfile | null;
  isRestoring: boolean;
  signIn: (phone: string, password: string) => Promise<UserProfile>;
  signOut: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<UserProfile>;
  refreshProfile: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, INITIAL_AUTH_STATE);
  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    accessTokenRef.current = state.session?.accessToken ?? null;
  }, [state.session?.accessToken]);

  const applySession = useCallback(async (data: AuthSessionData): Promise<UserProfile> => {
    accessTokenRef.current = data.accessToken;
    await setStoredRefreshToken(data.refreshToken);
    dispatch({
      type: 'SIGN_IN',
      session: {
        accessToken: data.accessToken,
        user: data.user,
      },
    });
    return data.user;
  }, []);

  const forceLogout = useCallback(async (): Promise<void> => {
    accessTokenRef.current = null;
    await clearStoredRefreshToken();
    dispatch({ type: 'SIGN_OUT' });
  }, []);

  const refreshWithStoredToken = useCallback(async (): Promise<AuthSessionData | null> => {
    const refreshToken = await getStoredRefreshToken();
    if (!refreshToken) {
      return null;
    }
    try {
      const refreshed = await apiRequest<AuthSessionData>('/auth/refresh', {
        method: 'POST',
        body: { refreshToken },
        skipAuthRefresh: true,
      });
      await applySession(refreshed);
      return refreshed;
    } catch {
      return null;
    }
  }, [applySession]);

  // Register token accessor + refresh handler once for apiRequest
  useEffect(() => {
    registerApiAuthBridge({
      getAccessToken: () => accessTokenRef.current,
      refreshSession: refreshWithStoredToken,
      forceLogout,
    });
  }, [refreshWithStoredToken, forceLogout]);

  // Restore session from persisted refresh token on app startup
  useEffect(() => {
    let mounted = true;
    void (async () => {
      const refreshToken = await getStoredRefreshToken();
      if (!refreshToken) {
        if (mounted) {
          dispatch({ type: 'RESTORE_COMPLETE', session: null });
        }
        return;
      }

      try {
        const refreshed = await apiRequest<AuthSessionData>('/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
          skipAuthRefresh: true,
        });
        accessTokenRef.current = refreshed.accessToken;
        await setStoredRefreshToken(refreshed.refreshToken);
        if (mounted) {
          dispatch({
            type: 'RESTORE_COMPLETE',
            session: {
              accessToken: refreshed.accessToken,
              user: refreshed.user,
            },
          });
        }
      } catch {
        accessTokenRef.current = null;
        await clearStoredRefreshToken();
        if (mounted) {
          dispatch({ type: 'RESTORE_COMPLETE', session: null });
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const signIn = useCallback(
    async (phone: string, password: string): Promise<UserProfile> => {
      const data = await apiRequest<AuthSessionData>('/auth/login', {
        method: 'POST',
        body: { phone, password },
        skipAuthRefresh: true,
      });
      return applySession(data);
    },
    [applySession],
  );

  const signOut = useCallback(async (): Promise<void> => {
    const refreshToken = await getStoredRefreshToken();
    if (refreshToken && accessTokenRef.current) {
      await apiRequest<{ success: boolean }>('/auth/logout', {
        method: 'POST',
        body: { refreshToken },
        skipAuthRefresh: true,
      }).catch(() => undefined);
    }
    await forceLogout();
  }, [forceLogout]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<UserProfile> => {
      const updatedUser = await apiRequest<UserProfile>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      // Backend revokes old refresh tokens on password change; re-login cleanly or update profile
      dispatch({ type: 'UPDATE_USER', user: updatedUser });
      // Silently sign in with the new password so a fresh refresh token is persisted in SecureStore
      try {
        const freshSession = await apiRequest<AuthSessionData>('/auth/login', {
          method: 'POST',
          body: { phone: updatedUser.phone, password: newPassword },
          skipAuthRefresh: true,
        });
        await applySession(freshSession);
      } catch {
        // Keep updated in-memory access session if silent re-issue failed
      }
      return updatedUser;
    },
    [applySession],
  );

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    try {
      const profile = await apiRequest<UserProfile>('/auth/me');
      dispatch({ type: 'UPDATE_USER', user: profile });
      return profile;
    } catch {
      return null;
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session: state.session,
      currentUser: state.session?.user ?? null,
      isRestoring: state.isRestoring,
      signIn,
      signOut,
      changePassword,
      refreshProfile,
    }),
    [state.session, state.isRestoring, signIn, signOut, changePassword, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
