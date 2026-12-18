"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { AuthProfileModal } from "@/components/AuthProfileModal";
import type { PointerOrigin } from "@/lib/motion";
import type {
  AuthResponse,
  SavedAuditSummary,
  SchemeType,
  UserProfile,
} from "@/types/audit";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

const TOKEN_KEY = "claimshield_session_token";
const LANG_KEY = "claimshield_preferred_lang";

interface AppContextValue {
  token: string | null;
  user: UserProfile | null;
  isBooting: boolean;
  lang: "en" | "hi";
  setLang: (l: "en" | "hi") => void;
  scheme: SchemeType;
  setScheme: (s: SchemeType) => void;
  roomLimit: number;
  setRoomLimit: (limit: number) => void;
  savedAudits: SavedAuditSummary[];
  refreshSavedAudits: (overrideToken?: string | null) => Promise<void>;
  handleAuthSuccess: (auth: AuthResponse) => Promise<void>;
  handleProfileUpdated: (updated: UserProfile) => void;
  handleLogout: () => Promise<void>;
  openAuthModal: (origin?: PointerOrigin) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isBooting, setIsBooting] = useState(true);

  const [lang, setLangState] = useState<"en" | "hi">("en");
  const [scheme, setScheme] = useState<SchemeType>("PRIVATE_INSURANCE");
  const [roomLimit, setRoomLimit] = useState<number>(5000);
  const [savedAudits, setSavedAudits] = useState<SavedAuditSummary[]>([]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authOrigin, setAuthOrigin] = useState<PointerOrigin>(null);

  const setLang = useCallback((nextLang: "en" | "hi") => {
    setLangState(nextLang);
    if (typeof window !== "undefined") {
      localStorage.setItem(LANG_KEY, nextLang);
    }
  }, []);

  const refreshSavedAudits = useCallback(
    async (overrideToken?: string | null) => {
      const activeToken = overrideToken === undefined ? token : overrideToken;
      if (!activeToken) {
        setSavedAudits([]);
        return;
      }
      try {
        const res = await fetch(`${API_BASE}/api/audits`, {
          headers: { "X-Session-Token": activeToken },
        });
        if (res.ok) {
          const data = await res.json();
          setSavedAudits(data.audits || []);
        }
      } catch {
        // ignore network error during background refresh
      }
    },
    [token]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const savedLang = localStorage.getItem(LANG_KEY);
    if (savedLang === "en" || savedLang === "hi") {
      setLangState(savedLang);
    }

    const storedToken = localStorage.getItem(TOKEN_KEY);
    const boot = async () => {
      if (storedToken) {
        try {
          const res = await fetch(`${API_BASE}/api/profile`, {
            headers: { "X-Session-Token": storedToken },
          });
          if (res.ok) {
            const prof: UserProfile = await res.json();
            setToken(storedToken);
            setUser(prof);
            setScheme(prof.default_scheme);
            setRoomLimit(prof.default_room_limit);
            setLangState(prof.preferred_lang);
            await refreshSavedAudits(storedToken);
          } else {
            localStorage.removeItem(TOKEN_KEY);
          }
        } catch {
          // ignore
        }
      }
      setIsBooting(false);
    };

    boot();
  }, [refreshSavedAudits]);

  const handleAuthSuccess = useCallback(
    async (auth: AuthResponse) => {
      if (typeof window !== "undefined") {
        localStorage.setItem(TOKEN_KEY, auth.token);
      }
      setToken(auth.token);
      setUser(auth.user);
      setScheme(auth.user.default_scheme);
      setRoomLimit(auth.user.default_room_limit);
      setLang(auth.user.preferred_lang);
      await refreshSavedAudits(auth.token);
    },
    [refreshSavedAudits, setLang]
  );

  const handleProfileUpdated = useCallback(
    (updated: UserProfile) => {
      setUser(updated);
      setScheme(updated.default_scheme);
      setRoomLimit(updated.default_room_limit);
      setLang(updated.preferred_lang);
    },
    [setLang]
  );

  const handleLogout = useCallback(async () => {
    if (token) {
      try {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: "POST",
          headers: { "X-Session-Token": token },
        });
      } catch {
        // ignore
      }
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem(TOKEN_KEY);
    }
    setToken(null);
    setUser(null);
    setSavedAudits([]);
  }, [token]);

  const openAuthModal = useCallback((origin: PointerOrigin = null) => {
    setAuthOrigin(origin);
    setAuthModalOpen(true);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AppContext.Provider
        value={{
          token,
          user,
          isBooting,
          lang,
          setLang,
          scheme,
          setScheme,
          roomLimit,
          setRoomLimit,
          savedAudits,
          refreshSavedAudits,
          handleAuthSuccess,
          handleProfileUpdated,
          handleLogout,
          openAuthModal,
        }}
      >
        {children}
        <AnimatePresence>
          {authModalOpen && (
            <AuthProfileModal
              key="global-auth-modal"
              lang={lang}
              user={user}
              token={token}
              origin={authOrigin}
              onAuthSuccess={handleAuthSuccess}
              onProfileUpdated={handleProfileUpdated}
              onLogout={handleLogout}
              onClose={() => setAuthModalOpen(false)}
            />
          )}
        </AnimatePresence>
      </AppContext.Provider>
    </MotionConfig>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used within AppProvider");
  }
  return ctx;
}
