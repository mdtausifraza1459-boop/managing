import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  needsPasswordSetup: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  setupPassword: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function postJson<T>(url: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || data?.message || 'Authentication request failed.');
  }
  return data as T;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      setUser(data?.user ?? null);
      setNeedsPasswordSetup(Boolean(data?.needsPasswordSetup));
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await postJson<{ user: AuthUser }>('/api/auth/login', { email, password });
    setUser(data.user);
    setNeedsPasswordSetup(false);
  }, []);

  const setupPassword = useCallback(async (email: string, password: string) => {
    const data = await postJson<{ user: AuthUser }>('/api/auth/setup-password', { email, password });
    setUser(data.user);
    setNeedsPasswordSetup(false);
  }, []);

  const logout = useCallback(async () => {
    await postJson('/api/auth/logout');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, needsPasswordSetup, refresh, login, setupPassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export async function changeAdminPassword(currentPassword: string, newPassword: string): Promise<void> {
  await postJson('/api/auth/change-password', { currentPassword, newPassword });
}
