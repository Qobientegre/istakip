import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, type MeResponse } from "./api";

interface AuthState {
  me: MeResponse | null;
  loading: boolean;
  refresh(): Promise<void>;
  setMe(me: MeResponse | null): void;
  can(permission: string): boolean;
  scope(permission: string): string | null | undefined;
  logout(): Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      setMe(await api<MeResponse>("/me"));
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) console.error(e);
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const value: AuthState = {
    me, loading, refresh, setMe,
    can: p => !!me?.permissions.some(g => g.permission === p),
    scope: p => me?.permissions.find(g => g.permission === p)?.scope,
    logout: async () => { await api("/auth/logout", { method: "POST", body: {} }); setMe(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("AuthProvider yok");
  return ctx;
};
