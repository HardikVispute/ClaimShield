"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FolderHeart,
  HeartPulse,
  MapPinned,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { FileUpload } from "@/components/ui/FileUpload";
import { schemeLabel, UI_COPY, type Lang } from "@/lib/i18n";
import {
  ANTICIPATION_HOVER,
  EASE_ORGANIC,
  setPointerOriginVars,
  SPRING_CRISP,
  SPRING_TACTILE,
  SQUASH_TAP,
} from "@/lib/motion";
import type { SchemeType, UserProfile } from "@/types/audit";

interface BillUploadViewProps {
  lang: Lang;
  scheme: SchemeType;
  roomLimit: number;
  user?: UserProfile | null;
  onChangeScheme: (s: SchemeType) => void;
  onChangeRoomLimit: (limit: number) => void;
  onUploadFile: (file: File) => void;
  onSubmitRawText: (text: string) => void;
  isChecking: boolean;
  errorMsg: string | null;
}

export function BillUploadView({
  lang,
  scheme,
  roomLimit,
  user = null,
  onChangeScheme,
  onChangeRoomLimit,
  onUploadFile,
  onSubmitRawText,
  isChecking,
  errorMsg,
}: BillUploadViewProps) {
  const t = UI_COPY[lang];
  const [showPaste, setShowPaste] = useState(false);
  const [rawText, setRawText] = useState("");

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-3.5 pt-2 sm:space-y-12 sm:px-0 sm:pt-4">
      {/* Balanced Two-Column Responsive Upload Hero */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: EASE_ORGANIC }}
          className="space-y-5 lg:col-span-5"
        >
          <span className="comic-pill inline-flex items-center gap-1.5 bg-emerald-100 px-3 py-1 text-xs font-bold text-zinc-900">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            {t.uploadHeroBadge}
          </span>

          <div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl">
              {t.uploadTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">
              {t.uploadSub}
            </p>
          </div>

          <div className="space-y-3 pt-1">
            {[
              { title: t.uploadBenefit1Title, desc: t.uploadBenefit1Desc },
              { title: t.uploadBenefit2Title, desc: t.uploadBenefit2Desc },
              { title: t.uploadBenefit3Title, desc: t.uploadBenefit3Desc },
            ].map((b) => (
              <div key={b.title} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                  strokeWidth={1.8}
                />
                <div>
                  <p className="text-xs font-semibold text-zinc-900">{b.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
                    {b.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {user && (
            <div className="comic-card-sm bg-white px-4 py-3 text-xs text-zinc-700">
              <span className="font-bold text-zinc-900">
                {user.name.split(" ")[0]}
              </span>{" "}
              · {schemeLabel(scheme, lang)} ·{" "}
              {roomLimit >= 50000
                ? t.noLimit
                : `₹${roomLimit.toLocaleString("en-IN")} ${t.perDay}`}
              <Link
                href="/profile"
                className="ml-2 font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
              >
                {t.navProfile}
              </Link>
            </div>
          )}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.05, ease: EASE_ORGANIC }}
          className="lg:col-span-7"
        >
          <AnimatePresence mode="wait">
            {!showPaste ? (
              <motion.div
                key="upload-dropzone"
                initial={{ opacity: 0, y: 6, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ duration: 0.2, ease: EASE_ORGANIC }}
              >
                <FileUpload
                  lang={lang}
                  disabled={isChecking}
                  onFileSelected={onUploadFile}
                />
                <div className="mt-3 flex justify-center">
                  <motion.button
                    type="button"
                    disabled={isChecking}
                    whileTap={SQUASH_TAP}
                    transition={SPRING_CRISP}
                    onClick={() => setShowPaste(true)}
                    className="inline-flex min-h-[36px] items-center rounded-md px-3 text-xs text-zinc-500 underline-offset-4 transition-colors hover:text-zinc-900 hover:underline disabled:opacity-50"
                  >
                    {t.orPaste}
                  </motion.button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="paste-panel"
                initial={{ opacity: 0, y: 8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ duration: 0.2, ease: EASE_ORGANIC }}
                className="comic-card p-6 sm:p-8"
              >
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="manual-bill"
                    className="text-sm font-medium text-zinc-900"
                  >
                    {t.pasteLabel}
                  </label>
                  <motion.button
                    type="button"
                    whileTap={SQUASH_TAP}
                    transition={SPRING_CRISP}
                    onClick={() => setShowPaste(false)}
                    className="min-h-[32px] rounded-md px-2 text-xs text-zinc-500 transition-colors hover:text-zinc-900"
                  >
                    {t.backToUpload}
                  </motion.button>
                </div>
                <textarea
                  id="manual-bill"
                  rows={6}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={
                    "City Hospital\nRoom rent (3 days) - 18000\nCoronary stent - 75000\nGloves and masks - 9500"
                  }
                  className="comic-input mt-3 w-full p-3.5 text-sm text-zinc-900 placeholder:text-zinc-400"
                />
                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-500">{t.onePerLine}</span>
                  <motion.button
                    type="button"
                    disabled={isChecking || rawText.trim().length < 5}
                    whileHover={ANTICIPATION_HOVER}
                    whileTap={SQUASH_TAP}
                    transition={SPRING_TACTILE}
                    onPointerDown={setPointerOriginVars}
                    onClick={() => onSubmitRawText(rawText)}
                    className="comic-btn origin-surface min-h-[42px] rounded-xl bg-amber-200 px-5 py-2.5 text-sm font-bold text-zinc-900 disabled:opacity-50"
                  >
                    {isChecking ? t.checkingBtn : t.checkBillBtn}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Coverage & Room Cap Selectors */}
          <div className="comic-card-sm mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-zinc-600">
            <label className="flex flex-1 items-center justify-between gap-2 sm:flex-initial">
              <span className="font-semibold text-zinc-600">{t.coverage}</span>
              <select
                value={scheme}
                onChange={(e) => onChangeScheme(e.target.value as SchemeType)}
                className="comic-input min-h-[36px] px-3 py-1.5 text-xs font-bold text-zinc-900"
              >
                <option value="PRIVATE_INSURANCE">{t.schemePrivate}</option>
                <option value="PM_JAY">{t.schemePmjay}</option>
                <option value="CGHS">{t.schemeCghs}</option>
              </select>
            </label>

            <label className="flex flex-1 items-center justify-between gap-2 sm:flex-initial">
              <span className="font-semibold text-zinc-600">{t.roomLimit}</span>
              <select
                value={roomLimit}
                onChange={(e) => onChangeRoomLimit(Number(e.target.value))}
                className="comic-input min-h-[36px] px-3 py-1.5 text-xs font-bold text-zinc-900"
              >
                <option value={3000}>₹3,000 {t.perDay}</option>
                <option value={5000}>₹5,000 {t.perDay}</option>
                <option value={8000}>₹8,000 {t.perDay}</option>
                <option value={100000}>{t.noLimit}</option>
              </select>
            </label>
          </div>

          <AnimatePresence>
            {errorMsg && (
              <motion.p
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_ORGANIC }}
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
              >
                {errorMsg}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>
      </section>

      {/* Rich 3-Step Plain-Language Guide */}
      <section className="border-t border-zinc-200 pt-8">
        <h2 className="text-base font-medium text-zinc-900">
          {t.howItWorksTitle}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            { title: t.howStep1Title, desc: t.howStep1Desc },
            { title: t.howStep2Title, desc: t.howStep2Desc },
            { title: t.howStep3Title, desc: t.howStep3Desc },
          ].map((step) => (
            <div
              key={step.title}
              className="comic-card-sm p-5"
            >
              <p className="text-sm font-bold text-zinc-900">{step.title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Dedicated Feature Pages Showcase */}
      <section className="border-t border-zinc-200 pt-8">
        <h2 className="text-base font-medium text-zinc-900">
          {t.exploreTitle}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              href: "/ai",
              title: lang === "hi" ? "कवच AI सहायक (चैट)" : "Kavach AI Health Chat",
              desc:
                lang === "hi"
                  ? "ChatGPT जैसा चैट सिस्टम — पुराने चैट इतिहास, मेडिकल प्रोफ़ाइल संदर्भ और AI क्रेडिट अपग्रेड के साथ।"
                  : "ChatGPT-style AI assistant with saved chat history, profile & bill context, and expandable AI credits.",
              icon: Sparkles,
              accent: "bg-amber-100 border-zinc-900 text-zinc-900",
            },
            {
              href: "/hospitals",
              title: t.exploreHospitalsTitle,
              desc: t.exploreHospitalsDesc,
              icon: MapPinned,
              accent: "bg-sky-50 border-zinc-900 text-zinc-900",
            },
            {
              href: "/profile",
              title: t.exploreProfileTitle,
              desc: t.exploreProfileDesc,
              icon: HeartPulse,
              accent: "bg-rose-50 border-rose-200 text-rose-700",
            },
            {
              href: "/rates",
              title: t.exploreRatesTitle,
              desc: t.exploreRatesDesc,
              icon: BookOpen,
              accent: "bg-emerald-50 border-emerald-200 text-emerald-700",
            },
            {
              href: "/bills",
              title: t.exploreBillsTitle,
              desc: t.exploreBillsDesc,
              icon: FolderHeart,
              accent: "bg-sky-50 border-sky-200 text-sky-700",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="comic-card group flex flex-col justify-between p-5 transition-transform hover:-translate-y-0.5"
              >
                <div>
                  <span
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-zinc-900 ${item.accent}`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={2} />
                  </span>
                  <h3 className="mt-3 text-sm font-bold text-zinc-900">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                    {item.desc}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-zinc-900 group-hover:underline">
                  {lang === "hi" ? "खोलें" : "Open"}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
