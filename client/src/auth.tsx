import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, onApiError, tokenStore } from './api';
import type { Me, Permission } from './types';

interface AuthState {
  me: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
  can: (p: Permission) => boolean;
  /** Demo switch: show buttons the user lacks permission for, to prove the API rejects them. */
  showRestricted: boolean;
  setShowRestricted: (v: boolean) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRestricted, setShowRestricted] = useState(false);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setMe(null);
      return;
    }
    try {
      const { user } = await api.get<{ user: Me }>('/auth/me');
      setMe(user);
    } catch {
      /* 401 handled by the listener below */
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  // Permissions can change at any time (the owner edits a template), so the UI
  // re-syncs on window focus, every 15s, and whenever the API says 403.
  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(refresh, 15000);
    const off = onApiError((err) => {
      if (err.status === 401) {
        tokenStore.clear();
        setMe(null);
      } else if (err.status === 403) {
        void refresh();
      }
    });
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
      off();
    };
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const { token, user } = await api.post<{ token: string; user: Me }>('/auth/login', { email, password });
    tokenStore.set(token);
    setMe(user);
  };

  const logout = () => {
    tokenStore.clear();
    setMe(null);
    setShowRestricted(false);
  };

  const can = (p: Permission) => !!me?.permissions.includes(p);

  return (
    <AuthContext.Provider value={{ me, loading, login, logout, refresh, can, showRestricted, setShowRestricted }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
