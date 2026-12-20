"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Ambulance,
  BookOpen,
  FileSearch,
  FolderHeart,
  HeartPulse,
  MapPinned,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { EmergencyAmbulancePanel } from "@/components/EmergencyAmbulancePanel";
import { useApp } from "@/context/AppContext";
import { UI_COPY } from "@/lib/i18n";
import {
  capturePointerOrigin,
  SPRING_CRISP,
  SQUASH_TAP,
  type PointerOrigin,
} from "@/lib/motion";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, lang, setLang, savedAudits, openAuthModal } = useApp();
  const t = UI_COPY[lang];

  const [sosOpen, setSosOpen] = useState(false);
  const [sosOrigin, setSosOrigin] = useState<PointerOrigin>(null);

  const navItems = [
    { href: "/", label: t.navAudit, shortLabel: lang === "hi" ? "बिल" : "Bill", icon: FileSearch, mobile: true },
    { href: "/ai", label: t.navAi, shortLabel: lang === "hi" ? "AI" : "AI", icon: Sparkles, mobile: true },
    { href: "/hospitals", label: t.navHospitals, shortLabel: lang === "hi" ? "अस्पताल" : "Care", icon: MapPinned, mobile: true },
    {
      href: "/bills",
      label:
        savedAudits.length > 0 && pathname !== "/bills"
          ? `${t.navBills} (${savedAudits.length})`
          : t.navBills,
      shortLabel: t.navBills,
      icon: FolderHeart,
      mobile: true,
    },
    { href: "/rates", label: t.navRates, shortLabel: lang === "hi" ? "दरें" : "Rates", icon: BookOpen, mobile: false },
    { href: "/profile", label: t.navProfile, shortLabel: lang === "hi" ? "प्रोफ़ाइल" : "ID", icon: HeartPulse, mobile: true },
  ];

  const firstName = user?.name?.split(" ")[0] || "";
  const isAiRoute = pathname === "/ai";

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-zinc-900">
      {/* Spacious Permanent Header */}
      <header className="no-print sticky top-0 z-40 border-b-2 border-zinc-900 bg-[#FAF9F7]/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-3 py-2.5 sm:px-6 md:py-3">
          <div className="flex min-w-0 items-center gap-3 lg:gap-5">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-extrabold tracking-tight text-zinc-900 sm:text-base"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-amber-200 text-zinc-900 shadow-[2px_2px_0px_#18181b]">
                <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <span className="hidden min-[390px]:inline md:hidden lg:inline">ClaimShield</span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 md:flex"
            >
              {navItems.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1 text-xs font-bold transition-colors xl:px-3 ${
                      active
                        ? "text-zinc-900"
                        : "text-zinc-600 hover:bg-white hover:text-zinc-900"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={SPRING_CRISP}
                        className="absolute inset-0 rounded-xl border-2 border-zinc-900 bg-amber-200 shadow-[2px_2px_0px_#18181b]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span className="relative z-10 xl:hidden">{item.shortLabel}</span>
                    <span className="relative z-10 hidden xl:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Global High-Contrast Emergency SOS */}
            <motion.button
              type="button"
              whileTap={SQUASH_TAP}
              transition={SPRING_CRISP}
              onClick={(e) => {
                setSosOrigin(capturePointerOrigin(e));
                setSosOpen(true);
              }}
              aria-label="Emergency ambulance and SOS"
              className="comic-btn inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 sm:min-h-[36px] sm:px-3 sm:text-xs"
            >
              <Ambulance className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              <span className="lg:hidden">SOS</span>
              <span className="hidden lg:inline">Emergency SOS</span>
            </motion.button>

            {user ? (
              <Link
                href="/profile"
                className="comic-btn inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-white px-2 py-1 text-[11px] font-bold text-zinc-900 sm:min-h-[34px] sm:gap-1.5 sm:px-2.5 sm:text-xs"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-zinc-900 bg-emerald-200 text-[10px] font-extrabold text-zinc-900">
                  {firstName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline">{firstName}</span>
                {user.medical_profile?.blood_group && (
                  <span className="hidden rounded-md border border-zinc-900 bg-rose-100 px-1 py-0.5 text-[10px] font-extrabold text-zinc-900 min-[420px]:inline">
                    {user.medical_profile.blood_group}
                  </span>
                )}
              </Link>
            ) : (
              <motion.button
                type="button"
                whileTap={SQUASH_TAP}
                transition={SPRING_CRISP}
                onClick={(e) => openAuthModal(capturePointerOrigin(e))}
                className="comic-btn min-h-[32px] shrink-0 whitespace-nowrap rounded-xl bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-900 sm:min-h-[34px] sm:px-3 sm:text-xs"
              >
                {t.signIn}
              </motion.button>
            )}

            {/* High-frequency language toggle */}
            <div className="flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-xl border-2 border-zinc-900 bg-white p-0.5 text-[11px] shadow-[2px_2px_0px_#18181b] sm:text-xs">
              {(
                [
                  ["en", "EN", "English"],
                  ["hi", "हिं", "हिंदी"],
                ] as const
              ).map(([code, mobileLabel, fullLabel]) => {
                const active = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`relative min-h-[24px] rounded-lg px-1.5 py-0.5 font-bold transition-colors sm:min-h-[26px] sm:px-2.5 ${
                      active ? "text-white" : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="lang-pill"
                        transition={SPRING_CRISP}
                        className="absolute inset-0 rounded-lg bg-zinc-900"
                      />
                    )}
                    <span className="relative z-10 sm:hidden">{mobileLabel}</span>
                    <span className="relative z-10 hidden sm:inline">
                      {fullLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Open Edge-to-Edge Main Canvas on Mobile, Spacious Expanded Width on Desktop */}
      <main
        className={
          isAiRoute
            ? "p-0 pb-[58px] md:px-6 md:py-5 md:pb-6"
            : "px-0 pb-24 pt-2 sm:px-4 md:px-6 md:pb-12 md:pt-6"
        }
      >
        {children}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t-2 border-zinc-900 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {navItems
            .filter((item) => item.mobile)
            .map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] font-bold transition-colors ${
                    active ? "bg-amber-100 text-zinc-900" : "text-zinc-500"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? "text-zinc-900" : "text-zinc-500"}`}
                    strokeWidth={active ? 2.2 : 1.8}
                  />
                  <span className="truncate">{item.shortLabel}</span>
                </Link>
              );
            })}
        </div>
      </nav>

      <AnimatePresence>
        {sosOpen && (
          <EmergencyAmbulancePanel
            key="global-sos-modal"
            mode="modal"
            origin={sosOrigin}
            onClose={() => setSosOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
