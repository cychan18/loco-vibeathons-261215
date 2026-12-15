"use client";

import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Role } from "@/src/access/rules";

const STORAGE_KEY = "loco.session";

export type SessionUser = {
  username: string;
  display_name: string;
  role: Role;
};

type AuthContextValue = {
  ready: boolean;
  token: string | null;
  user: SessionUser | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [storageReady, setStorageReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const loginMutation = useMutation(api.auth.login);
  const logoutMutation = useMutation(api.auth.logout);
  const me = useQuery(api.auth.me, storageReady && token ? { token } : "skip");
  const sessionPending = storageReady && token !== null && me === undefined;
  const user = token && me ? me : null;

  useEffect(() => {
    setToken(window.localStorage.getItem(STORAGE_KEY));
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady || !token || me !== null) return;
    window.localStorage.removeItem(STORAGE_KEY);
    setToken(null);
  }, [storageReady, token, me]);

  async function login(username: string, password: string) {
    const result = await loginMutation({ username, password });
    window.localStorage.setItem(STORAGE_KEY, result.token);
    setToken(result.token);
  }

  async function logout() {
    const current = token;
    window.localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    if (!current) return;
    try {
      await logoutMutation({ token: current });
    } catch {
      // The local session is already cleared.
    }
  }

  return (
    <AuthContext.Provider
      value={{ ready: storageReady && !sessionPending, token, user, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("登入狀態尚未準備好");
  return value;
}
