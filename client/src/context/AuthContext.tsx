import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { PublicUser } from '@conquest/shared';
import { authApi } from '../services/api.js';
import { createSocket } from '../services/socket.js';

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  socket: Socket | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('cb_token'));
  const [socket, setSocket] = useState<Socket | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem('cb_token')) return;
    const res = await authApi.me();
    setUser(res.user);
  }, []);

  useEffect(() => {
    if (!token) {
      setSocket((prev) => {
        prev?.disconnect();
        return null;
      });
      setLoading(false);
      return;
    }

    let cancelled = false;
    let activeSocket: Socket | null = null;

    authApi
      .me()
      .then(({ user }) => {
        if (cancelled) return;
        setUser(user);
        activeSocket = createSocket(token);
        setSocket(activeSocket);
      })
      .catch(() => {
        if (cancelled) return;
        localStorage.removeItem('cb_token');
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      activeSocket?.disconnect();
    };
  }, [token]);

  async function login(username: string, password: string) {
    const res = await authApi.login(username, password);
    localStorage.setItem('cb_token', res.token);
    setToken(res.token);
    setUser(res.user);
  }

  async function register(username: string, password: string) {
    const res = await authApi.register(username, password);
    localStorage.setItem('cb_token', res.token);
    setToken(res.token);
    setUser(res.user);
  }

  function logout() {
    localStorage.removeItem('cb_token');
    socket?.disconnect();
    setSocket(null);
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, token, socket, loading, login, register, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}