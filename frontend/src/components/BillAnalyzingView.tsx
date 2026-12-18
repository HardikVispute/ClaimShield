"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { UI_COPY, type Lang } from "@/lib/i18n";
import { EASE_ORGANIC, SPRING_TACTILE } from "@/lib/motion";

interface BillAnalyzingViewProps {
  lang: Lang;
  sourceLabel: string;
  activeStep: number;
}

const STEP_PERCENTS = [22, 50, 78, 96];

export function BillAnalyzingView({
  lang,
  sourceLabel,
  activeStep,
}: BillAnalyzingViewProps) {
  const t = UI_COPY[lang];
  const steps = t.analysisSteps;
  const clampedStep = Math.max(0, Math.min(steps.length - 1, activeStep));
  const progressPct = STEP_PERCENTS[clampedStep];

  const displayLabel =
    sourceLabel === "Pasted hospital bill" ? t.pastedLabel : sourceLabel;

  return (
    <div className="mx-auto max-w-xl pt-10 sm:pt-16">
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={SPRING_TACTILE}
        className="comic-card p-8"
      >
        <p className="truncate text-xs text-zinc-500">{displayLabel}</p>
        <h1 className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900">
          {t.reviewingTitle}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">{t.reviewingSub}</p>

        {/* Slow in, slow out progress bar */}
        <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full border-2 border-zinc-900 bg-zinc-100">
          <motion.div
            className="h-full bg-amber-300"
            initial={{ width: "8%" }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.65, ease: EASE_ORGANIC }}
          />
        </div>

        <ul className="mt-6 space-y-3.5">
          {steps.map((label, idx) => {
            const done = idx < clampedStep;
            const current = idx === clampedStep;

            return (
              <motion.li
                key={label}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  duration: 0.2,
                  delay: idx * 0.045,
                  ease: EASE_ORGANIC,
                }}
                className="flex items-center gap-3 text-sm"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                  {done ? (
                    <motion.span
                      key="done"
                      initial={{ scaleX: 1.22, scaleY: 0.84, opacity: 0.6 }}
                      animate={{ scaleX: 1, scaleY: 1, opacity: 1 }}
                      transition={{ duration: 0.22, ease: EASE_ORGANIC }}
                      className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
                    >
                      <Check className="h-3 w-3" strokeWidth={2.2} />
                    </motion.span>
                  ) : current ? (
                    <span className="relative flex h-4 w-4 items-center justify-center">
                      <motion.span
                        animate={{ scale: [1, 1.8, 1], opacity: [0.45, 0, 0.45] }}
                        transition={{
                          duration: 1.3,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                        className="absolute h-2.5 w-2.5 rounded-full bg-zinc-900/25"
                      />
                      <span className="h-2 w-2 rounded-full bg-zinc-900" />
                    </span>
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-zinc-300" />
                  )}
                </span>
                <span
                  className={
                    done
                      ? "text-zinc-500 transition-colors"
                      : current
                        ? "font-medium text-zinc-900 transition-colors"
                        : "text-zinc-400 transition-colors"
                  }
                >
                  {label}
                </span>
              </motion.li>
            );
          })}
        </ul>
      </motion.div>
    </div>
  );
}
