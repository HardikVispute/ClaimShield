"use client";

import { useState } from "react";
import { motion, useDragControls } from "framer-motion";
import { X } from "lucide-react";
import { UI_COPY, type Lang } from "@/lib/i18n";
import {
  ANTICIPATION_HOVER,
  EASE_ORGANIC,
  getModalTransformOrigin,
  RUBBER_BAND_PROPS,
  setPointerOriginVars,
  SPRING_CRISP,
  SPRING_TACTILE,
  SQUASH_TAP,
  type PointerOrigin,
} from "@/lib/motion";
import type { AuthResponse, SchemeType, UserProfile } from "@/types/audit";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

interface AuthProfileModalProps {
  lang: Lang;
  user: UserProfile | null;
  token: string | null;
  origin?: PointerOrigin;
  onAuthSuccess: (auth: AuthResponse) => void;
  onProfileUpdated: (user: UserProfile) => void;
  onLogout: () => void;
  onClose: () => void;
}

export function AuthProfileModal({
  lang,
  user,
  token,
  origin = null,
  onAuthSuccess,
  onProfileUpdated,
  onLogout,
  onClose,
}: AuthProfileModalProps) {
  const t = UI_COPY[lang];
  const dragControls = useDragControls();
  const [tab, setTab] = useState<"login" | "register">("login");

  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [password, setPassword] = useState("");
  const [insurerName, setInsurerName] = useState(user?.insurer_name || "");
  const [defaultScheme, setDefaultScheme] = useState<SchemeType>(
    user?.default_scheme || "PRIVATE_INSURANCE"
  );
  const [defaultRoomLimit, setDefaultRoomLimit] = useState<number>(
    user?.default_room_limit || 5000
  );
  const [preferredLang, setPreferredLang] = useState<"en" | "hi">(
    user?.preferred_lang || lang
  );

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState(false);

  const handleLoginOrRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const endpoint =
        tab === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        tab === "login"
          ? { email, password }
          : {
              name,
              email,
              password,
              default_scheme: defaultScheme,
              default_room_limit: defaultRoomLimit,
              preferred_lang: preferredLang,
              insurer_name: insurerName || null,
            };

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = Array.isArray(data?.detail)
          ? String(data.detail[0]?.msg || "Please check your details.").replace(/^Value error,\s*/i, "")
          : String(data?.detail || "Could not sign in.");
        throw new Error(msg);
      }
      onAuthSuccess(data as AuthResponse);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedNote(false);
    try {
      const res = await fetch(`${API_BASE}/api/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Token": token,
        },
        body: JSON.stringify({
          name,
          insurer_name: insurerName,
          default_scheme: defaultScheme,
          default_room_limit: defaultRoomLimit,
          preferred_lang: preferredLang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = Array.isArray(data?.detail)
          ? String(data.detail[0]?.msg || "Could not save profile.").replace(/^Value error,\s*/i, "")
          : String(data?.detail || "Could not save profile.");
        throw new Error(msg);
      }
      onProfileUpdated(data as UserProfile);
      setSavedNote(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_ORGANIC }}
      onClick={onClose}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
    >
      <motion.div
        {...RUBBER_BAND_PROPS}
        dragListener={false}
        dragControls={dragControls}
        onClick={(e) => e.stopPropagation()}
        style={{ transformOrigin: getModalTransformOrigin(origin) }}
        initial={{ opacity: 0, scale: 0.88, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 8 }}
        transition={SPRING_TACTILE}
        className="comic-card w-full max-w-md p-6"
      >
        <div
          onPointerDown={(e) => dragControls.start(e)}
          className="flex cursor-grab items-center justify-between border-b border-zinc-100 pb-4 active:cursor-grabbing"
        >
          <h2 className="text-base font-medium text-zinc-900">
            {user
              ? t.profileTitle
              : tab === "login"
                ? t.signInTab
                : t.createProfileTitle}
          </h2>
          <motion.button
            type="button"
            whileTap={SQUASH_TAP}
            transition={SPRING_CRISP}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            className="min-h-[32px] rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            aria-label={t.close}
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </motion.button>
        </div>

        {!user ? (
          <>
            <div className="mt-4 flex rounded-xl border-2 border-zinc-900 bg-[#FAF9F7] p-0.5 text-xs">
              {(
                [
                  ["login", t.signInTab],
                  ["register", t.createTab],
                ] as const
              ).map(([tabKey, tabLabel]) => {
                const active = tab === tabKey;
                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => {
                      setTab(tabKey);
                      setErrorMsg(null);
                    }}
                    className={`relative min-h-[32px] flex-1 rounded-lg py-1.5 font-bold transition-colors ${
                      active ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-900"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="auth-tab-pill"
                        transition={SPRING_CRISP}
                        className="absolute inset-0 rounded-lg border border-zinc-900 bg-amber-200"
                      />
                    )}
                    <span className="relative z-10">{tabLabel}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleLoginOrRegister} className="mt-4 space-y-3.5 text-xs">
              {tab === "register" && (
                <div>
                  <label className="block text-zinc-600">{t.fullName}</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-zinc-600">{t.email}</label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-600">{t.password}</label>
                <input
                  type="password"
                  required
                  minLength={tab === "register" ? 8 : 1}
                  maxLength={128}
                  autoComplete={tab === "register" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === "register" ? "Min 8 chars (letter + number)" : "••••••••"}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
                />
                {tab === "register" && (
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Use at least 8 characters including 1 letter and 1 number.
                  </p>
                )}
              </div>

              {tab === "register" && (
                <>
                  <div>
                    <label className="block text-zinc-600">{t.insurerLabel}</label>
                    <input
                      type="text"
                      value={insurerName}
                      onChange={(e) => setInsurerName(e.target.value)}
                      placeholder="Star Health, HDFC Ergo..."
                      className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-zinc-600">{t.defaultCoverage}</label>
                      <select
                        value={defaultScheme}
                        onChange={(e) => setDefaultScheme(e.target.value as SchemeType)}
                        className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-2.5 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
                      >
                        <option value="PRIVATE_INSURANCE">{t.schemePrivateShort}</option>
                        <option value="PM_JAY">{t.schemePmjay}</option>
                        <option value="CGHS">{t.schemeCghsShort}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-zinc-600">{t.roomLimit}</label>
                      <select
                        value={defaultRoomLimit}
                        onChange={(e) => setDefaultRoomLimit(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-2.5 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
                      >
                        <option value={3000}>₹3,000 {t.perDay}</option>
                        <option value={5000}>₹5,000 {t.perDay}</option>
                        <option value={8000}>₹8,000 {t.perDay}</option>
                        <option value={100000}>{t.noLimit}</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {errorMsg && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {errorMsg}
                </p>
              )}

              <motion.button
                type="submit"
                disabled={saving}
                whileHover={ANTICIPATION_HOVER}
                whileTap={SQUASH_TAP}
                transition={SPRING_TACTILE}
                onPointerDown={setPointerOriginVars}
                className="comic-btn origin-surface min-h-[42px] w-full rounded-xl bg-amber-200 py-2.5 text-sm font-bold text-zinc-900 disabled:opacity-50"
              >
                {saving
                  ? t.pleaseWait
                  : tab === "login"
                    ? t.signInTab
                    : t.createTab}
              </motion.button>
            </form>
          </>
        ) : (
          <form onSubmit={handleUpdateProfile} className="mt-4 space-y-3.5 text-xs">
            <p className="text-zinc-500">{user.email}</p>

            <div>
              <label className="block text-zinc-600">{t.fullName}</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-zinc-600">{t.insurerEditLabel}</label>
              <input
                type="text"
                value={insurerName}
                onChange={(e) => setInsurerName(e.target.value)}
                placeholder={t.optional}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-zinc-600">{t.defaultCoverage}</label>
                <select
                  value={defaultScheme}
                  onChange={(e) => setDefaultScheme(e.target.value as SchemeType)}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-2.5 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
                >
                  <option value="PRIVATE_INSURANCE">{t.schemePrivateShort}</option>
                  <option value="PM_JAY">{t.schemePmjay}</option>
                  <option value="CGHS">{t.schemeCghsShort}</option>
                </select>
              </div>
              <div>
                <label className="block text-zinc-600">{t.roomLimit}</label>
                <select
                  value={defaultRoomLimit}
                  onChange={(e) => setDefaultRoomLimit(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-2.5 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
                >
                  <option value={3000}>₹3,000 {t.perDay}</option>
                  <option value={5000}>₹5,000 {t.perDay}</option>
                  <option value={8000}>₹8,000 {t.perDay}</option>
                  <option value={100000}>{t.noLimit}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-zinc-600">{t.preferredLang}</label>
              <select
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value as "en" | "hi")}
                className="mt-1 w-full rounded-lg border border-zinc-200 bg-[#FAF9F7] px-2.5 py-2 text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
              >
                <option value="en">English</option>
                <option value="hi">हिंदी</option>
              </select>
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {errorMsg}
              </p>
            )}
            {savedNote && (
              <p className="text-xs text-emerald-700">{t.profileUpdated}</p>
            )}

            <div className="flex items-center justify-between pt-2">
              <motion.button
                type="button"
                whileTap={SQUASH_TAP}
                transition={SPRING_CRISP}
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="min-h-[34px] text-xs text-zinc-500 hover:text-zinc-900"
              >
                {t.signOut}
              </motion.button>
              <motion.button
                type="submit"
                disabled={saving}
                whileHover={ANTICIPATION_HOVER}
                whileTap={SQUASH_TAP}
                transition={SPRING_TACTILE}
                onPointerDown={setPointerOriginVars}
                className="comic-btn origin-surface min-h-[38px] rounded-xl bg-amber-200 px-4 py-2 text-xs font-bold text-zinc-900 disabled:opacity-50"
              >
                {saving ? t.saving : t.saveChanges}
              </motion.button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}
