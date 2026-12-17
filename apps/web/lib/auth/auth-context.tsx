"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { clearActiveWorkspace } from "@/lib/api/workspace";

import { getCurrentUser, logout as logoutRequest } from "./auth";

import { clearTokens } from "./storage";

import type { AuthUser } from "./types";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  applyProfile: (profile: Omit<AuthUser, "sub">) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  async function loadUser() {
    setIsLoading(true);

    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
    } catch {
      clearActiveWorkspace();
      clearTokens();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (pathname === "/login" || pathname === "/register") {
      setIsLoading(false);
      return;
    }

    void loadUser();
  }, [pathname]);

  useEffect(() => {
    if (!user?.theme) return;
    const root = document.documentElement;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      root.dataset.theme = user.theme === "dark" || (user.theme === "system" && system.matches) ? "dark" : "light";
    };
    applyTheme();
    system.addEventListener("change", applyTheme);
    return () => {
      system.removeEventListener("change", applyTheme);
      delete root.dataset.theme;
    };
  }, [user?.theme]);

  async function logout() {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
      clearActiveWorkspace();
      clearTokens();
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        logout,
        refreshUser: loadUser,
        applyProfile: (profile) => setUser((current) => current ? { ...current, ...profile, sub: current.sub } : null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
