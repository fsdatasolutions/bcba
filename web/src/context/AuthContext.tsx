import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { UserDto, UserRole } from '@bcba/shared';
import { tokenStorage } from '../api/client';
import { authApi } from '../api';

interface AuthUser extends UserDto {
  accountId: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: { email: string; password: string; displayName: string; accountName: string }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore user from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem('user');
    const token = tokenStorage.getAccessToken();
    if (stored && token) {
      try {
        setUser(JSON.parse(stored));
      } catch {
        tokenStorage.clearTokens();
      }
    }
    setIsLoading(false);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await authApi.login({ email, password });
    tokenStorage.setTokens(result.tokens.accessToken, result.tokens.refreshToken);
    const authUser: AuthUser = { ...result.user };
    localStorage.setItem('user', JSON.stringify(authUser));
    setUser(authUser);
  }, []);

  const register = useCallback(async (data: { email: string; password: string; displayName: string; accountName: string }) => {
    const result = await authApi.register(data);
    tokenStorage.setTokens(result.tokens.accessToken, result.tokens.refreshToken);
    const authUser: AuthUser = { ...result.user, accountId: (result.user as any).accountId || '' };
    localStorage.setItem('user', JSON.stringify(authUser));
    setUser(authUser);
  }, []);

  const logout = useCallback(() => {
    tokenStorage.clearTokens();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
