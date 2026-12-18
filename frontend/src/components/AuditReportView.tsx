"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Copy, Download, FileCheck2 } from "lucide-react";
import { BillChatBox } from "@/components/BillChatBox";
import { API_BASE } from "@/context/AppContext";
import { downloadAuthenticatedFile } from "@/lib/download";
import {
  localizeDocName,
  localizeDocReason,
  localizeExplanation,
  localizeProcedure,
  PLAIN_STATUS_COPY,
  UI_COPY,
} from "@/lib/i18n";
import {
  ANTICIPATION_HOVER,
  capturePointerOrigin,
  EASE_ORGANIC,
  setPointerOriginVars,
  SPRING_CRISP,
  SPRING_FOLLOW_THROUGH,
  SPRING_TACTILE,
  SQUASH_TAP,
  useCountUp,
  type PointerOrigin,
} from "@/lib/motion";
import type { AuditReport, ChatMsg, SchemeType } from "@/types/audit";

interface AuditReportViewProps {
  report: AuditReport;
  lang: "en" | "hi";
  activeScheme: SchemeType;
  isUpdatingScheme: boolean;
  attachedDocIds: Set<string>;
  liveApprovalChance: number;
  initialChatMessages?: ChatMsg[];
  sessionToken?: string | null;
  canSwitchScheme?: boolean;
  onChangeScheme: (scheme: SchemeType) => void;
  onToggleDoc: (id: string) => void;
  onReset: () => void;
  onOpenLetter: (origin?: PointerOrigin) => void;
}

function formatINR(val: number): string {
  return "₹" + Math.round(val).toLocaleString("en-IN");
}

export function AuditReportView({
  report,
  lang,
  activeScheme,
  isUpdatingScheme,
  attachedDocIds,
  liveApprovalChance,
  initialChatMessages,
  sessionToken,
  canSwitchScheme = true,
  onChangeScheme,
  onToggleDoc,
  onReset,
  onOpenLetter,
}: AuditReportViewProps) {
  const t = UI_COPY[lang];
  const statusMap = PLAIN_STATUS_COPY[lang];

  const [expandedRules, setExpandedRules] = useState<Set<string>>(new Set());
  const [copiedScript, setCopiedScript] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownloadOfficialPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadAuthenticatedFile(
        `${API_BASE}/api/audits/${encodeURIComponent(report.audit_id)}/pdf`,
        `ClaimShield_Official_Report_${report.audit_id}.pdf`,
        sessionToken
      );
    } catch {
      // silent retry fallback
    } finally {
      setDownloadingPdf(false);
    }
  };

  const animatedSavings = useCountUp(report.total_overcharge, 420);

  const flaggedItems = useMemo(
    () => report.line_items.filter((i) => i.status !== "FAIR"),
    [report.line_items]
  );

  const categoryTotals = useMemo(() => {
    const groups: Record<string, number> = {
      [t.catCap]: 0,
      [t.catOverpriced]: 0,
      [t.catNonPayable]: 0,
      [t.catDuplicate]: 0,
    };
    for (const item of flaggedItems) {
      if (item.status === "CAP_BREACH") groups[t.catCap] += item.overcharge_amount;
      else if (item.status === "OVERCHARGED") groups[t.catOverpriced] += item.overcharge_amount;
      else if (item.status === "IRDAI_NON_PAYABLE") groups[t.catNonPayable] += item.overcharge_amount;
      else if (item.status === "DUPLICATE") groups[t.catDuplicate] += item.overcharge_amount;
    }
    return Object.entries(groups).filter(([, amt]) => amt > 0);
  }, [flaggedItems, t.catCap, t.catDuplicate, t.catNonPayable, t.catOverpriced]);

  const missingCount = report.stg_checks.filter((d) => !attachedDocIds.has(d.id)).length;

  const actionSteps = useMemo(() => {
    const hasCap = flaggedItems.some((i) => i.status === "CAP_BREACH");
    const hasDup = flaggedItems.some((i) => i.status === "DUPLICATE");
    const hasNonPayable = flaggedItems.some((i) => i.status === "IRDAI_NON_PAYABLE");

    if (lang === "hi") {
      const steps: string[] = [];
      if (flaggedItems.length === 0) {
        steps.push("इस बिल के सभी शुल्क सामान्य और उचित सीमा के भीतर हैं। आप इसे बिना विवाद के आगे बढ़ा सकते हैं।");
      } else {
        steps.push(
          `अंतिम भुगतान करने से पहले बिलिंग काउंटर से ${formatINR(report.total_overcharge)} की कटौती के लिए संशोधित बिल मांगें।`
        );
      }
      if (hasCap) {
        steps.push("इम्प्लांट या स्टेंट का बैच स्टिकर और निर्माता रसीद मांगें ताकि सरकारी मूल्य सीमा से अधिक शुल्क हटे।");
      }
      if (hasDup || hasNonPayable) {
        steps.push("दोहरे चार्ज और दस्ताने/मास्क/एडमिशन जैसे अलग से न जुड़ने वाले शुल्कों को हटाने के लिए कहें।");
      }
      if (report.proportionate_deduction_warning) {
        steps.push("अतिरिक्त बीमा कटौती से बचने के लिए अस्पताल से पूछें कि क्या कमरे का किराया आपकी पॉलिसी सीमा के अनुरूप किया जा सकता है।");
      }
      if (missingCount > 0) {
        steps.push(`बीमा क्लेम भेजने से पहले ऊपर चिह्नित ${missingCount} छूटे हुए मेडिकल कागजात अस्पताल से प्राप्त करें।`);
      } else {
        steps.push("आपकी सभी आवश्यक मेडिकल रिपोर्ट तैयार हैं — अब औपचारिक पत्र के साथ क्लेम जमा करें।");
      }
      return steps;
    }

    const steps: string[] = [];
    if (flaggedItems.length === 0) {
      steps.push("All itemized charges fall within standard hospital norms. No billing dispute is needed.");
    } else {
      steps.push(
        `Ask the hospital billing desk for a revised invoice reducing ${formatINR(report.total_overcharge)} before making the final payment.`
      );
    }
    if (hasCap) {
      steps.push(
        "Request the implant batch sticker and manufacturer invoice to enforce the government price ceiling."
      );
    }
    if (hasDup || hasNonPayable) {
      steps.push(
        "Point out the duplicate entry and non-billable consumables/admin fees using the message template below."
      );
    }
    if (report.proportionate_deduction_warning) {
      steps.push(
        "Ask the hospital if they can align room billing to your policy room cap to avoid extra insurer deductions."
      );
    }
    if (missingCount > 0) {
      steps.push(
        `Collect the remaining ${missingCount} pending medical record${missingCount > 1 ? "s" : ""} from the ward desk before submitting your claim.`
      );
    } else {
      steps.push("All key medical records are ready. You can print or submit the formal claim pack.");
    }
    return steps;
  }, [flaggedItems, lang, missingCount, report.proportionate_deduction_warning, report.total_overcharge]);

  const billingMessage = useMemo(() => {
    const topNames = flaggedItems
      .slice(0, 3)
      .map((i) => i.description)
      .join(", ");

    if (lang === "hi") {
      if (flaggedItems.length === 0) {
        return `महोदय/महोदया, कृपया ${report.hospital_name} के ${formatINR(report.total_billed)} के बिल के साथ सभी आवश्यक डिस्चार्ज और जांच रिपोर्ट संलग्न करें ताकि बीमा क्लेम समय पर पास हो सके।`;
      }
      return `महोदय/महोदया, ${report.hospital_name} के ${formatINR(report.total_billed)} के बिल की समीक्षा में ${flaggedItems.length} मदों (${topNames}) में कुल ${formatINR(report.total_overcharge)} का अतिरिक्त या अमान्य शुल्क पाया गया है। कृपया सरकारी मूल्य सीमा और बीमा नियमों के अनुसार संशोधित बिल जारी करें।`;
    }

    if (flaggedItems.length === 0) {
      return `Hello, please confirm all itemized charges and supporting medical reports are enclosed with this ${formatINR(report.total_billed)} bill from ${report.hospital_name} for smooth insurance settlement.`;
    }
    return `Hello, upon reviewing the ${formatINR(report.total_billed)} bill from ${report.hospital_name}, ${flaggedItems.length} items (${topNames}) show ${formatINR(report.total_overcharge)} in overcharges, duplicate billing, or non-billable supplies. Please issue a revised invoice aligned with official price caps and insurance billing rules before final settlement.`;
  }, [flaggedItems, lang, report.hospital_name, report.total_billed, report.total_overcharge]);

  const fairPct =
    report.total_billed > 0
      ? Math.max(0, Math.min(100, (report.total_fair / report.total_billed) * 100))
      : 100;

  const toggleRule = (id: string) => {
    setExpandedRules((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(billingMessage);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const warningText =
    lang === "hi"
      ? report.proportionate_deduction_warning_hi || report.proportionate_deduction_warning
      : report.proportionate_deduction_warning;

  return (
    <div className="mx-auto max-w-[1200px]">
      {/* Top quiet action bar with comfortable Fitts's law targets */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 px-3 sm:mb-5 sm:px-0">
        <motion.button
          type="button"
          whileHover={{ x: -2 }}
          whileTap={SQUASH_TAP}
          transition={SPRING_CRISP}
          onClick={onReset}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 text-sm text-zinc-600 transition-colors hover:text-zinc-900"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          {t.checkAnother}
        </motion.button>

        <div className="flex items-center gap-2.5">
          <motion.button
            type="button"
            whileHover={ANTICIPATION_HOVER}
            whileTap={SQUASH_TAP}
            transition={SPRING_TACTILE}
            onPointerDown={setPointerOriginVars}
            onClick={(e) => onOpenLetter(capturePointerOrigin(e))}
            className="comic-btn origin-surface origin-surface-light min-h-[38px] rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-zinc-900"
          >
            {t.formalLetter}
          </motion.button>
          <motion.button
            type="button"
            disabled={downloadingPdf}
            whileHover={ANTICIPATION_HOVER}
            whileTap={SQUASH_TAP}
            transition={SPRING_TACTILE}
            onPointerDown={setPointerOriginVars}
            onClick={handleDownloadOfficialPdf}
            className="comic-btn origin-surface inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-200 px-3.5 py-2 text-xs font-bold text-zinc-900 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={2} />
            {downloadingPdf ? t.generatingPdf : t.downloadOfficialPdf}
          </motion.button>
        </div>
      </div>

      {/* Main Paper Report Sheet (Solid drawing depth) */}
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: EASE_ORGANIC }}
        className="print-sheet comic-surface p-4 sm:p-8 md:p-10"
      >
        {/* Report Header */}
        <header className="border-b border-zinc-200 pb-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-xl font-medium tracking-tight text-zinc-900">
              {report.hospital_name}
            </h1>
            <span className="font-mono text-xs text-zinc-400">
              {report.audited_at_ist}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-zinc-500">
              {localizeProcedure(report, lang)} · {report.line_items.length} {t.chargesReviewed}
            </p>

            {/* Frequency of use + Interruptible motion: crisp shared pill */}
            {canSwitchScheme && (
              <div className="no-print flex items-center gap-2">
                {isUpdatingScheme && (
                  <span className="text-xs text-zinc-400">{t.updating}</span>
                )}
                <div className="inline-flex rounded-xl border-2 border-zinc-900 bg-[#FAF9F7] p-0.5 text-xs">
                  {(
                    [
                      ["PRIVATE_INSURANCE", t.schemePrivateShort],
                      ["PM_JAY", t.schemePmjay],
                      ["CGHS", t.schemeCghsShort],
                    ] as [SchemeType, string][]
                  ).map(([val, label]) => {
                    const active = activeScheme === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        disabled={isUpdatingScheme}
                        onClick={() => onChangeScheme(val)}
                        className={`relative min-h-[28px] rounded-lg px-2.5 py-1 font-bold transition-colors ${
                          active
                            ? "text-zinc-900"
                            : "text-zinc-500 hover:text-zinc-900"
                        } disabled:opacity-50`}
                      >
                        {active && (
                          <motion.span
                            layoutId="scheme-pill"
                            transition={SPRING_CRISP}
                            className="absolute inset-0 rounded-lg border border-zinc-900 bg-amber-200"
                          />
                        )}
                        <span className="relative z-10">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Three Calm Key Figures + Visual Bill Composition Bar */}
        <section className="border-b border-zinc-200 py-6">
          <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-3">
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_ORGANIC }}
            >
              <p className="text-xs text-zinc-500">{t.totalBilled}</p>
              <p className="mt-1 text-2xl font-medium tracking-tight text-zinc-900 tabular-nums">
                {formatINR(report.total_billed)}
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.055, ease: EASE_ORGANIC }}
            >
              <p className="text-xs text-zinc-500">{t.fairEstimate}</p>
              <p className="mt-1 text-2xl font-medium tracking-tight text-zinc-900 tabular-nums">
                {formatINR(report.total_fair)}
              </p>
            </motion.div>

            {/* Von Restorff + Exaggeration + Peak-end rule + Follow-through */}
            <motion.div
              key={`${report.audit_id}-${report.scheme}-${report.total_overcharge}`}
              initial={{ opacity: 0, scale: 0.94, y: 6 }}
              animate={{
                opacity: 1,
                scale: report.total_overcharge > 0 ? [0.94, 1.045, 1] : 1,
                y: 0,
              }}
              transition={{ duration: 0.28, delay: 0.11, ease: EASE_ORGANIC }}
              className={
                report.total_overcharge > 0
                  ? "comic-card-sm bg-emerald-100 px-3.5 py-2.5"
                  : ""
              }
            >
              <p className="text-xs text-zinc-600">{t.potentialSavings}</p>
              <div className="mt-1 flex items-baseline gap-2">
                <p
                  className={`text-2xl font-medium tracking-tight tabular-nums ${
                    report.total_overcharge > 0 ? "text-emerald-700" : "text-zinc-900"
                  }`}
                >
                  {formatINR(animatedSavings)}
                </p>
                {report.savings_percent > 0 && (
                  <motion.span
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.18, ...SPRING_FOLLOW_THROUGH }}
                    className="text-xs font-medium text-emerald-700 tabular-nums"
                  >
                    ({report.savings_percent}% {t.ofBill})
                  </motion.span>
                )}
              </div>
            </motion.div>
          </div>

          <div className="mt-6">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-100">
              {report.total_overcharge === 0 ? (
                <motion.div
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 0.28, ease: EASE_ORGANIC }}
                  className="h-full bg-emerald-600"
                />
              ) : (
                <>
                  <motion.div
                    initial={{ width: "0%" }}
                    animate={{ width: `${fairPct}%` }}
                    transition={{ duration: 0.28, ease: EASE_ORGANIC }}
                    className="h-full bg-zinc-800"
                  />
                  <motion.div
                    initial={{ width: "0%" }}
                    animate={{ width: `${100 - fairPct}%` }}
                    transition={{ duration: 0.28, delay: 0.06, ease: EASE_ORGANIC }}
                    className="h-full bg-red-600/80"
                  />
                </>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 tabular-nums">
              {categoryTotals.length === 0 ? (
                <span className="text-emerald-700">{t.allFairNote}</span>
              ) : (
                categoryTotals.map(([label, amt]) => (
                  <span key={label}>
                    {label}:{" "}
                    <span className="font-medium text-zinc-800">
                      {formatINR(amt)}
                    </span>
                  </span>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Plain-Language Summary */}
        <section className="border-b border-zinc-200 py-6">
          <p className="text-sm leading-relaxed text-zinc-700">
            {lang === "en" ? report.summary_en : report.summary_hi}
          </p>

          {warningText && (
            <p className="mt-4 border-l-2 border-amber-500 pl-3.5 text-xs leading-relaxed text-zinc-600">
              {warningText}
            </p>
          )}
        </section>

        {/* Clean Itemized Breakdown with staggered rows & interruptible rule reveal */}
        <section className="border-b border-zinc-200 py-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-sm font-medium text-zinc-900">
              {t.itemizedBreakdown}
            </h2>
            <span className="text-xs text-zinc-500">
              {flaggedItems.length}{" "}
              {flaggedItems.length === 1 ? t.issueFound : t.issuesFound}
            </span>
          </div>

          <div className="divide-y divide-zinc-100">
            {report.line_items.map((item, idx) => {
              const flagged = item.status !== "FAIR";
              const st = statusMap[item.status];
              const isRuleOpen = expandedRules.has(item.id);
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(idx * 0.032, 0.28),
                    ease: EASE_ORGANIC,
                  }}
                  className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-start"
                >
                  <div className="min-w-0 flex-1 pr-4">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="text-sm font-medium text-zinc-900">
                        {item.description}
                      </span>
                      <span className={`text-xs font-medium ${st.tone}`}>
                        {st.label}
                      </span>
                    </div>
                    {flagged && (
                      <div className="mt-0.5 text-xs text-zinc-500">
                        <span>{localizeExplanation(item, lang)}</span>
                        {item.rule_citation && (
                          <>
                            {" "}
                            <button
                              type="button"
                              onClick={() => toggleRule(item.id)}
                              className="no-print text-zinc-400 underline underline-offset-2 transition-colors hover:text-zinc-700"
                            >
                              {isRuleOpen ? t.hideRule : t.ruleDetails}
                            </button>
                            <AnimatePresence initial={false}>
                              {isRuleOpen && (
                                <motion.p
                                  initial={{ opacity: 0, height: 0, y: -2 }}
                                  animate={{ opacity: 1, height: "auto", y: 0 }}
                                  exit={{ opacity: 0, height: 0, y: -2 }}
                                  transition={{ duration: 0.18, ease: EASE_ORGANIC }}
                                  className="mt-1.5 overflow-hidden border-l-2 border-zinc-200 pl-2.5 text-[11px] text-zinc-600"
                                >
                                  {t.basis} {item.rule_citation}
                                </motion.p>
                              )}
                            </AnimatePresence>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-baseline gap-2.5 text-sm tabular-nums sm:justify-end">
                    {flagged ? (
                      <>
                        <span className="text-zinc-400 line-through">
                          {formatINR(item.billed_amount)}
                        </span>
                        <span className="font-medium text-zinc-900">
                          {formatINR(item.fair_amount)}
                        </span>
                        <span className="text-xs font-medium text-red-700">
                          -{formatINR(item.overcharge_amount)}
                        </span>
                      </>
                    ) : (
                      <span className="text-zinc-700">
                        {formatINR(item.billed_amount)}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Minimalist Interactive Claim Checklist */}
        <section className="border-b border-zinc-200 py-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-zinc-900">
                {t.papersTitle}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">{t.papersSub}</p>
            </div>
            <span className="text-sm font-medium text-zinc-900 tabular-nums">
              {t.approvalChance}{" "}
              <motion.span
                key={liveApprovalChance}
                initial={{ scale: 0.92 }}
                animate={{ scale: [0.92, 1.08, 1] }}
                transition={{ duration: 0.22, ease: EASE_ORGANIC }}
                className={`inline-block ${
                  liveApprovalChance >= 75
                    ? "text-emerald-700"
                    : liveApprovalChance >= 50
                      ? "text-amber-700"
                      : "text-red-700"
                }`}
              >
                {liveApprovalChance}%
              </motion.span>
            </span>
          </div>

          <div className="divide-y divide-zinc-200 rounded-xl border-2 border-zinc-900 overflow-hidden">
            {report.stg_checks.map((doc) => {
              const checked = attachedDocIds.has(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onToggleDoc(doc.id)}
                  className="flex min-h-[52px] w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-zinc-50 active:bg-zinc-100/70"
                >
                  <motion.span
                    animate={
                      checked
                        ? { scaleX: [1.15, 0.95, 1], scaleY: [0.85, 1.06, 1] }
                        : { scaleX: 1, scaleY: 1 }
                    }
                    transition={{ duration: 0.16, ease: EASE_ORGANIC }}
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                      checked
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-300 bg-white"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" strokeWidth={2} />}
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm transition-colors ${
                        checked
                          ? "text-zinc-500 line-through"
                          : "font-medium text-zinc-900"
                      }`}
                    >
                      {localizeDocName(doc, lang)}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {localizeDocReason(doc, lang)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs tabular-nums ${
                      checked ? "text-emerald-700" : "text-zinc-400"
                    }`}
                  >
                    {checked ? t.ready : `+${doc.risk_impact}%`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Peak-end rule: rewarding calm ending bar when all required papers are ready */}
          <AnimatePresence>
            {missingCount === 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4 }}
                transition={SPRING_TACTILE}
                className="no-print comic-card-sm mt-4 flex flex-wrap items-center justify-between gap-3 bg-emerald-100 px-4 py-3 text-xs text-zinc-900"
              >
                <div className="flex items-center gap-2 font-bold">
                  <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-800" strokeWidth={2} />
                  <span>{t.allPapersReady}</span>
                </div>
                <motion.button
                  type="button"
                  whileHover={ANTICIPATION_HOVER}
                  whileTap={SQUASH_TAP}
                  transition={SPRING_TACTILE}
                  onPointerDown={setPointerOriginVars}
                  onClick={(e) => onOpenLetter(capturePointerOrigin(e))}
                  className="comic-btn origin-surface min-h-[34px] rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-zinc-900"
                >
                  {t.openDisputeLetter}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Action Plan + Ready-to-Send Billing Desk Message */}
        <section className="grid grid-cols-1 gap-6 pt-6 md:grid-cols-2">
          <div>
            <h2 className="text-sm font-medium text-zinc-900">
              {t.whatToDoNext}
            </h2>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-zinc-600">
              {actionSteps.map((step, idx) => (
                <li key={idx} className="flex gap-2.5">
                  <span className="shrink-0 font-mono text-zinc-400">
                    {idx + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="comic-card-sm bg-[#FAF9F7] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-zinc-900">
                {t.messageForDesk}
              </h2>
              <motion.button
                type="button"
                whileTap={SQUASH_TAP}
                transition={SPRING_TACTILE}
                onPointerDown={setPointerOriginVars}
                onClick={handleCopyMessage}
                className={`comic-btn origin-surface origin-surface-light no-print inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  copiedScript
                    ? "bg-emerald-200 text-zinc-900"
                    : "bg-white text-zinc-900"
                }`}
              >
                {copiedScript ? (
                  <>
                    <motion.span
                      initial={{ scale: 0.6 }}
                      animate={{ scale: [0.6, 1.25, 1] }}
                      transition={{ duration: 0.2, ease: EASE_ORGANIC }}
                      className="inline-flex"
                    >
                      <Check className="h-3 w-3 text-emerald-700" strokeWidth={2.2} />
                    </motion.span>
                    {t.copied}
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" strokeWidth={1.5} />
                    {t.copy}
                  </>
                )}
              </motion.button>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-zinc-600">
              {billingMessage}
            </p>
          </div>
        </section>

        <BillChatBox
          report={report}
          lang={lang}
          initialMessages={initialChatMessages}
          sessionToken={sessionToken}
        />
      </motion.article>
    </div>
  );
}
