"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setToken, getToken, type User } from "@/lib/api";

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (e: string, p: string) => Promise<User>;
  register: (b: Record<string, string>) => Promise<User>;
  googleSignIn: (credential: string) => Promise<User>;
  logout: () => void;
  can: (perm: string) => boolean;
};
const AuthContext = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) { setLoading(false); return; }
    api<User>("/auth/me").then(setUser).catch(() => setToken(null)).finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api<{ token: string; user: User }>("/auth/login", { body: { email, password }, auth: false });
    setToken(r.token); setUser(r.user); return r.user;
  }, []);
  const register = useCallback(async (b: Record<string, string>) => {
    const r = await api<{ token: string; user: User }>("/auth/register", { body: b, auth: false });
    setToken(r.token); setUser(r.user); return r.user;
  }, []);
  const googleSignIn = useCallback(async (credential: string) => {
    const r = await api<{ token: string; user: User }>("/auth/google", { body: { credential }, auth: false });
    setToken(r.token); setUser(r.user); return r.user;
  }, []);
  const logout = useCallback(() => { setToken(null); setUser(null); }, []);
  const can = useCallback((p: string) => !!user?.permissions.includes(p), [user]);

  return <AuthContext.Provider value={{ user, loading, login, register, googleSignIn, logout, can }}>{children}</AuthContext.Provider>;
}
