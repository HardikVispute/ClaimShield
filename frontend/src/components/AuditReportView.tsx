"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  PiggyBank,
  Sparkles,
} from "lucide-react";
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
  const [itemFilter, setItemFilter] = useState<"all" | "issues">("all");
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

  const visibleItems = useMemo(() => {
    const base = itemFilter === "issues" ? flaggedItems : report.line_items;
    return [...base].sort((a, b) => {
      const aFlag = a.status !== "FAIR" ? 0 : 1;
      const bFlag = b.status !== "FAIR" ? 0 : 1;
      if (aFlag !== bFlag) return aFlag - bFlag;
      return b.overcharge_amount - a.overcharge_amount;
    });
  }, [flaggedItems, itemFilter, report.line_items]);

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

        {/* Giant Potential Savings Spotlight Hero */}
        <section className="border-b-2 border-zinc-900/10 py-6">
          {report.total_overcharge > 0 ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left Spotlight Savings Card */}
              <motion.div
                key={`${report.audit_id}-${report.scheme}-${report.total_overcharge}`}
                initial={{ opacity: 0, scale: 0.96, y: 6 }}
                animate={{
                  opacity: 1,
                  scale: [0.96, 1.02, 1],
                  y: 0,
                }}
                transition={{ duration: 0.3, ease: EASE_ORGANIC }}
                className="comic-card flex flex-col justify-between bg-emerald-200 p-5 sm:p-7 lg:col-span-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-zinc-900 bg-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wide text-zinc-900 shadow-[2px_2px_0px_#18181b]">
                    <PiggyBank className="h-4 w-4 text-emerald-700" strokeWidth={2.2} />
                    {t.potentialSavings}
                  </span>
                  {report.savings_percent > 0 && (
                    <motion.span
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.16, ...SPRING_FOLLOW_THROUGH }}
                      className="rounded-full border-2 border-zinc-900 bg-amber-200 px-3.5 py-1 text-xs font-extrabold text-zinc-900 shadow-[2px_2px_0px_#18181b] sm:text-sm tabular-nums"
                    >
                      {lang === "hi"
                        ? `कुल बिल का ${report.savings_percent}% बचत`
                        : `Save ${report.savings_percent}% on this bill`}
                    </motion.span>
                  )}
                </div>

                <div className="mt-4">
                  <p className="text-4xl font-black leading-none tracking-tight text-zinc-900 tabular-nums sm:text-5xl md:text-6xl">
                    {formatINR(animatedSavings)}
                  </p>
                  <p className="mt-3 text-sm font-medium leading-snug text-zinc-800 sm:text-base">
                    {lang === "hi"
                      ? `हमें ${flaggedItems.length} ज़्यादा या गलत चार्ज मिले। भुगतान से पहले नया बिल मांगें।`
                      : `We found ${flaggedItems.length} extra or unfair ${flaggedItems.length === 1 ? "charge" : "charges"}. Ask the hospital to revise this bill before paying.`}
                  </p>

                  {/* Critical Billing-Desk CTAs right inside the hero */}
                  <div className="no-print mt-5 flex flex-wrap gap-2.5">
                    <motion.button
                      type="button"
                      disabled={downloadingPdf}
                      whileTap={SQUASH_TAP}
                      transition={SPRING_TACTILE}
                      onClick={handleDownloadOfficialPdf}
                      className="comic-btn inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-60 sm:flex-initial"
                    >
                      <Download className="h-4 w-4 shrink-0" strokeWidth={2.2} />
                      {downloadingPdf
                        ? t.generatingPdf
                        : lang === "hi"
                          ? "विवाद रिपोर्ट PDF डाउनलोड करें"
                          : "Download Dispute Report PDF"}
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={SQUASH_TAP}
                      transition={SPRING_TACTILE}
                      onClick={handleCopyMessage}
                      className={`comic-btn inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-zinc-900 sm:flex-initial ${
                        copiedScript ? "bg-amber-200" : "bg-white hover:bg-zinc-50"
                      }`}
                    >
                      {copiedScript ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-700" strokeWidth={2.4} />
                          {t.copied}
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 shrink-0" strokeWidth={2} />
                          {lang === "hi"
                            ? "बिलिंग काउंटर संदेश कॉपी करें"
                            : "Copy Message for Billing Desk"}
                        </>
                      )}
                    </motion.button>
                  </div>
                </div>
              </motion.div>

              {/* Right Companion Big-Number Cards */}
              <div className="grid grid-cols-2 gap-3.5 lg:col-span-5 lg:grid-cols-1">
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.05, ease: EASE_ORGANIC }}
                  className="comic-card-sm flex flex-col justify-center bg-white p-4 sm:p-5"
                >
                  <p className="text-xs font-bold text-zinc-600 sm:text-sm">
                    {t.totalBilled}
                  </p>
                  <p className="mt-1 text-2xl font-black tracking-tight text-zinc-900 tabular-nums sm:text-3xl">
                    {formatINR(report.total_billed)}
                  </p>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: 0.1, ease: EASE_ORGANIC }}
                  className="comic-card-sm flex flex-col justify-center bg-amber-50 p-4 sm:p-5"
                >
                  <p className="text-xs font-bold text-zinc-700 sm:text-sm">
                    {t.fairEstimate}
                  </p>
                  <p className="mt-1 text-2xl font-black tracking-tight text-emerald-800 tabular-nums sm:text-3xl">
                    {formatINR(report.total_fair)}
                  </p>
                </motion.div>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: EASE_ORGANIC }}
              className="comic-card flex flex-col justify-between gap-4 bg-emerald-100 p-6 sm:flex-row sm:items-center sm:p-7"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-zinc-900 bg-white shadow-[2px_2px_0px_#18181b]">
                  <CheckCircle2 className="h-6 w-6 text-emerald-700" strokeWidth={2.4} />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                    {lang === "hi" ? "अच्छी खबर" : "Good news — this bill looks fair"}
                  </p>
                  <p className="mt-1 text-3xl font-black tracking-tight text-zinc-900 tabular-nums sm:text-4xl">
                    ₹0{" "}
                    <span className="text-base font-bold text-zinc-700">
                      {lang === "hi" ? "अतिरिक्त शुल्क" : "extra charged"}
                    </span>
                  </p>
                </div>
              </div>
              <div className="comic-card-sm bg-white px-5 py-3 sm:text-right">
                <p className="text-xs font-bold text-zinc-600">{t.totalBilled}</p>
                <p className="text-3xl font-black tracking-tight text-zinc-900 tabular-nums">
                  {formatINR(report.total_billed)}
                </p>
              </div>
            </motion.div>
          )}

          {/* Clear Visual Money Split Bar */}
          <div className="mt-6">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold sm:text-sm">
              <span className="inline-flex items-center gap-1.5 text-emerald-800">
                <span className="h-3 w-3 rounded-full border border-zinc-900 bg-emerald-500" />
                {lang === "hi" ? "सही हिस्सा:" : "Fair part:"}{" "}
                <span className="tabular-nums">{Math.round(fairPct)}%</span>
              </span>
              {report.total_overcharge > 0 && (
                <span className="inline-flex items-center gap-1.5 text-rose-800">
                  <span className="h-3 w-3 rounded-full border border-zinc-900 bg-rose-400" />
                  {lang === "hi" ? "ज़्यादा / गलत चार्ज:" : "Extra charges:"}{" "}
                  <span className="tabular-nums">{Math.round(100 - fairPct)}%</span>
                </span>
              )}
            </div>

            <div className="flex h-4 w-full overflow-hidden rounded-full border-2 border-zinc-900 bg-white">
              {report.total_overcharge === 0 ? (
                <motion.div
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 0.28, ease: EASE_ORGANIC }}
                  className="h-full bg-emerald-500"
                />
              ) : (
                <>
                  <motion.div
                    initial={{ width: "0%" }}
                    animate={{ width: `${fairPct}%` }}
                    transition={{ duration: 0.28, ease: EASE_ORGANIC }}
                    className="h-full bg-emerald-500"
                  />
                  <motion.div
                    initial={{ width: "0%" }}
                    animate={{ width: `${100 - fairPct}%` }}
                    transition={{ duration: 0.28, delay: 0.06, ease: EASE_ORGANIC }}
                    className="h-full border-l-2 border-zinc-900 bg-rose-400"
                  />
                </>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold sm:text-sm tabular-nums">
              {categoryTotals.length === 0 ? (
                <span className="rounded-full border-2 border-zinc-900 bg-emerald-100 px-3.5 py-1 text-emerald-900">
                  {t.allFairNote}
                </span>
              ) : (
                categoryTotals.map(([label, amt]) => (
                  <span
                    key={label}
                    className="rounded-full border-2 border-zinc-900 bg-white px-3.5 py-1 text-zinc-900 shadow-[2px_2px_0px_#18181b]"
                  >
                    {label}:{" "}
                    <span className="font-black text-rose-700">
                      {formatINR(amt)}
                    </span>
                  </span>
                ))
              )}
            </div>
          </div>
        </section>

        {/* Readable Plain-Language Summary & Room-Limit Callout */}
        <section className="border-b-2 border-zinc-900/10 py-6">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-zinc-900 bg-amber-100">
              <Sparkles className="h-4 w-4 text-zinc-900" strokeWidth={2.2} />
            </span>
            <p className="text-sm leading-relaxed text-zinc-800 sm:text-base">
              {lang === "en" ? report.summary_en : report.summary_hi}
            </p>
          </div>

          {warningText && (
            <div className="mt-4 flex items-start gap-3 rounded-2xl border-2 border-zinc-900 bg-amber-100 p-4 shadow-[2px_2px_0px_#18181b]">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-800"
                strokeWidth={2.2}
              />
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-zinc-900 sm:text-sm">
                  {lang === "hi" ? "कमरा किराया सावधानी" : "Room Rent Watch-Out"}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-800">
                  {warningText}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Clear Card-Based Line-by-Line Breakdown (Problems Sorted First!) */}
        <section className="border-b-2 border-zinc-900/10 py-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-zinc-900 sm:text-lg">
                {t.itemizedBreakdown}
              </h2>
              <p className="text-xs font-medium text-zinc-600 sm:text-sm">
                {flaggedItems.length > 0
                  ? lang === "hi"
                    ? `${flaggedItems.length} ${flaggedItems.length === 1 ? t.issueFound : t.issuesFound} — सबसे ज़रूरी गड़बड़ियाँ ऊपर दिखाई गई हैं।`
                    : `${flaggedItems.length} ${flaggedItems.length === 1 ? t.issueFound : t.issuesFound} — biggest savings shown first.`
                  : t.allFairNote}
              </p>
            </div>

            {flaggedItems.length > 0 && (
              <div className="no-print inline-flex rounded-xl border-2 border-zinc-900 bg-[#FAF9F7] p-0.5 text-xs font-bold">
                {(
                  [
                    [
                      "all",
                      lang === "hi"
                        ? `सभी (${report.line_items.length})`
                        : `All items (${report.line_items.length})`,
                    ],
                    [
                      "issues",
                      lang === "hi"
                        ? `केवल गड़बड़ियाँ (${flaggedItems.length})`
                        : `Only issues (${flaggedItems.length})`,
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setItemFilter(key)}
                    className={`min-h-[30px] rounded-lg px-3 py-1 transition-colors ${
                      itemFilter === key
                        ? "border border-zinc-900 bg-amber-200 text-zinc-900"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            {visibleItems.map((item, idx) => {
              const flagged = item.status !== "FAIR";
              const st = statusMap[item.status];
              const isRuleOpen = expandedRules.has(item.id);
              const badgeBg =
                item.status === "OVERCHARGED"
                  ? "bg-amber-200 text-zinc-900"
                  : "bg-rose-200 text-zinc-900";

              if (!flagged) {
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.18,
                      delay: Math.min(idx * 0.025, 0.24),
                      ease: EASE_ORGANIC,
                    }}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-600"
                        strokeWidth={2.2}
                      />
                      <span className="text-sm font-semibold text-zinc-900 sm:text-base">
                        {item.description}
                      </span>
                      <span className="hidden rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 sm:inline-block">
                        {st.label}
                      </span>
                    </div>
                    <span className="text-base font-bold text-zinc-900 tabular-nums">
                      {formatINR(item.billed_amount)}
                    </span>
                  </motion.div>
                );
              }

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
                  className="rounded-2xl border-2 border-zinc-900 bg-rose-50/50 p-4 shadow-[2px_2px_0px_#18181b] sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-bold text-zinc-900">
                      {item.description}
                    </span>
                    <span
                      className={`rounded-full border-2 border-zinc-900 px-3 py-0.5 text-xs font-extrabold ${badgeBg}`}
                    >
                      {st.label}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                    {localizeExplanation(item, lang)}
                  </p>

                  {item.rule_citation && (
                    <div className="mt-1.5">
                      <button
                        type="button"
                        onClick={() => toggleRule(item.id)}
                        className="no-print text-xs font-bold text-zinc-600 underline underline-offset-2 transition-colors hover:text-zinc-900"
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
                            className="mt-1.5 overflow-hidden rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-700"
                          >
                            <span className="font-bold">{t.basis}</span>{" "}
                            {item.rule_citation}
                          </motion.p>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* 3-Column Plain-Language Price Comparison Strip */}
                  <div className="mt-3.5 grid grid-cols-3 gap-2 sm:gap-3">
                    <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2">
                      <p className="text-[11px] font-semibold text-zinc-500">
                        {lang === "hi" ? "अस्पताल ने लिया" : "Hospital charged"}
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-zinc-500 line-through tabular-nums sm:text-base">
                        {formatINR(item.billed_amount)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2">
                      <p className="text-[11px] font-semibold text-zinc-500">
                        {lang === "hi" ? "सही कीमत" : "Fair price"}
                      </p>
                      <p className="mt-0.5 text-sm font-extrabold text-zinc-900 tabular-nums sm:text-base">
                        {formatINR(item.fair_amount)}
                      </p>
                    </div>
                    <div className="rounded-xl border-2 border-zinc-900 bg-emerald-200 px-2.5 py-2 sm:px-3">
                      <p className="text-[11px] font-extrabold text-emerald-950">
                        {lang === "hi" ? "आपकी बचत" : "You save"}
                      </p>
                      <p className="mt-0.5 text-base font-black text-zinc-900 tabular-nums sm:text-lg">
                        {formatINR(item.overcharge_amount)}
                      </p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Big Visual Claim Approval Gauge & Interactive Checklist */}
        <section className="border-b-2 border-zinc-900/10 py-6">
          <div className="mb-4">
            <h2 className="text-base font-extrabold text-zinc-900 sm:text-lg">
              {t.papersTitle}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600 sm:text-sm">
              {t.papersSub}
            </p>
          </div>

          <div className="comic-card-sm mb-4 bg-[#FAF9F7] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-zinc-600">
                  {t.approvalChance}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-800">
                  {liveApprovalChance >= 75
                    ? lang === "hi"
                      ? "बढ़िया! क्लेम पास होने की मज़बूत संभावना है।"
                      : "Strong chance of claim approval."
                    : liveApprovalChance >= 50
                      ? lang === "hi"
                        ? "अच्छा है — बाकी बचे कागज़ भी जोड़ें।"
                        : "Good — add the remaining papers below."
                      : lang === "hi"
                        ? "क्लेम जमा करने से पहले ज़रूरी कागज़ ज़रूर जोड़ें।"
                        : "Collect the missing papers before claiming."}
                </p>
              </div>
              <motion.span
                key={liveApprovalChance}
                initial={{ scale: 0.9 }}
                animate={{ scale: [0.9, 1.08, 1] }}
                transition={{ duration: 0.22, ease: EASE_ORGANIC }}
                className={`text-4xl font-black tracking-tight tabular-nums sm:text-5xl ${
                  liveApprovalChance >= 75
                    ? "text-emerald-700"
                    : liveApprovalChance >= 50
                      ? "text-amber-700"
                      : "text-rose-700"
                }`}
              >
                {liveApprovalChance}%
              </motion.span>
            </div>
            <div className="mt-3 h-3.5 w-full overflow-hidden rounded-full border-2 border-zinc-900 bg-white">
              <motion.div
                initial={false}
                animate={{ width: `${liveApprovalChance}%` }}
                transition={{ duration: 0.25, ease: EASE_ORGANIC }}
                className={`h-full ${
                  liveApprovalChance >= 75
                    ? "bg-emerald-500"
                    : liveApprovalChance >= 50
                      ? "bg-amber-400"
                      : "bg-rose-400"
                }`}
              />
            </div>
          </div>

          <div className="overflow-hidden divide-y-2 divide-zinc-200 rounded-2xl border-2 border-zinc-900 bg-white">
            {report.stg_checks.map((doc) => {
              const checked = attachedDocIds.has(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onToggleDoc(doc.id)}
                  className={`flex min-h-[60px] w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                    checked ? "bg-emerald-50/50" : "hover:bg-amber-50/40"
                  }`}
                >
                  <motion.span
                    animate={
                      checked
                        ? { scaleX: [1.15, 0.95, 1], scaleY: [0.85, 1.06, 1] }
                        : { scaleX: 1, scaleY: 1 }
                    }
                    transition={{ duration: 0.16, ease: EASE_ORGANIC }}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                      checked
                        ? "border-zinc-900 bg-emerald-500 text-white"
                        : "border-zinc-900 bg-white"
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" strokeWidth={2.6} />}
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm sm:text-base transition-colors ${
                        checked
                          ? "font-medium text-zinc-500 line-through"
                          : "font-bold text-zinc-900"
                      }`}
                    >
                      {localizeDocName(doc, lang)}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-600 sm:text-sm">
                      {localizeDocReason(doc, lang)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border border-zinc-900 px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                      checked
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-amber-100 text-zinc-900"
                    }`}
                  >
                    {checked
                      ? `${t.ready} ✓`
                      : `+${doc.risk_impact}% ${lang === "hi" ? "मदद" : "boost"}`}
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
                className="no-print comic-card-sm mt-4 flex flex-wrap items-center justify-between gap-3 bg-emerald-100 px-4 py-3 text-xs text-zinc-900 sm:text-sm"
              >
                <div className="flex items-center gap-2 font-bold">
                  <FileCheck2 className="h-5 w-5 shrink-0 text-emerald-800" strokeWidth={2} />
                  <span>{t.allPapersReady}</span>
                </div>
                <motion.button
                  type="button"
                  whileHover={ANTICIPATION_HOVER}
                  whileTap={SQUASH_TAP}
                  transition={SPRING_TACTILE}
                  onPointerDown={setPointerOriginVars}
                  onClick={(e) => onOpenLetter(capturePointerOrigin(e))}
                  className="comic-btn origin-surface min-h-[36px] rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-900"
                >
                  {t.openDisputeLetter}
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Visual Numbered Next Steps + Ready-to-Send Billing Counter Message */}
        <section className="grid grid-cols-1 gap-6 pt-6 md:grid-cols-2">
          <div>
            <h2 className="text-base font-extrabold text-zinc-900 sm:text-lg">
              {t.whatToDoNext}
            </h2>
            <ol className="mt-3 space-y-2.5">
              {actionSteps.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-xl border-2 border-zinc-900 bg-[#FAF9F7] p-3.5 text-sm leading-relaxed text-zinc-800"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-zinc-900 bg-amber-200 text-xs font-black text-zinc-900">
                    {idx + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="comic-card-sm bg-[#FAF9F7] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-zinc-900">
                {t.messageForDesk}
              </h2>
              <motion.button
                type="button"
                whileTap={SQUASH_TAP}
                transition={SPRING_TACTILE}
                onPointerDown={setPointerOriginVars}
                onClick={handleCopyMessage}
                className={`comic-btn origin-surface origin-surface-light no-print inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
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
                      <Check className="h-3.5 w-3.5 text-emerald-700" strokeWidth={2.2} />
                    </motion.span>
                    {t.copied}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.8} />
                    {t.copy}
                  </>
                )}
              </motion.button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-800">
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
