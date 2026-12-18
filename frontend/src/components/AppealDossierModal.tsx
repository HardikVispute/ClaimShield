"use client";

import { useState } from "react";
import { motion, useDragControls } from "framer-motion";
import { Download, X } from "lucide-react";
import { API_BASE, useApp } from "@/context/AppContext";
import { downloadAuthenticatedFile } from "@/lib/download";
import {
  localizeDocName,
  localizeProcedure,
  schemeLabel,
  UI_COPY,
  type Lang,
} from "@/lib/i18n";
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
import type { AuditReport } from "@/types/audit";

interface AppealDossierModalProps {
  lang: Lang;
  report: AuditReport;
  attachedDocIds: Set<string>;
  liveApprovalChance: number;
  origin?: PointerOrigin;
  onClose: () => void;
}

function formatINR(val: number): string {
  return "₹" + Math.round(val).toLocaleString("en-IN");
}

export function AppealDossierModal({
  lang,
  report,
  attachedDocIds,
  liveApprovalChance,
  origin = null,
  onClose,
}: AppealDossierModalProps) {
  const t = UI_COPY[lang];
  const { token } = useApp();
  const [downloading, setDownloading] = useState(false);
  const flaggedItems = report.line_items.filter((i) => i.status !== "FAIR");
  const dragControls = useDragControls();

  const handleDownloadLetterPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadAuthenticatedFile(
        `${API_BASE}/api/audits/${encodeURIComponent(report.audit_id)}/pdf?mode=letter`,
        `ClaimShield_Dispute_Letter_${report.audit_id}.pdf`,
        token
      );
    } catch {
      // ignore
    } finally {
      setDownloading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_ORGANIC }}
      onClick={onClose}
      className="print-only-modal fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/50 p-4 sm:p-8"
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
        className="print-sheet comic-card w-full max-w-3xl p-6 text-zinc-900 sm:p-10"
      >
        <div
          onPointerDown={(e) => dragControls.start(e)}
          className="no-print mb-6 flex cursor-grab items-center justify-between border-b border-zinc-200 pb-4 active:cursor-grabbing"
        >
          <span className="text-xs font-medium text-zinc-500">
            {t.letterChrome}
          </span>
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              disabled={downloading}
              whileHover={ANTICIPATION_HOVER}
              whileTap={SQUASH_TAP}
              transition={SPRING_TACTILE}
              onPointerDown={(e) => {
                e.stopPropagation();
                setPointerOriginVars(e);
              }}
              onClick={handleDownloadLetterPdf}
              className="comic-btn origin-surface inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-200 px-3.5 py-2 text-xs font-bold text-zinc-900 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={2} />
              {downloading ? t.generatingPdf : t.downloadOfficialPdf}
            </motion.button>
            <motion.button
              type="button"
              whileTap={SQUASH_TAP}
              transition={SPRING_CRISP}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
              className="comic-btn min-h-[36px] rounded-xl bg-white p-2 text-zinc-900"
              aria-label={t.close}
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </motion.button>
          </div>
        </div>

        <div className="border-b border-zinc-900 pb-4">
          <h2 className="text-lg font-medium text-zinc-900">{t.letterTitle}</h2>
          <p className="mt-1 text-xs text-zinc-500">
            {t.reference} {report.audit_id} · {report.audited_at_ist}
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div>
            <p className="text-zinc-500">{t.hospital}</p>
            <p className="mt-0.5 font-medium text-zinc-900">{report.hospital_name}</p>
          </div>
          <div>
            <p className="text-zinc-500">{t.treatment}</p>
            <p className="mt-0.5 font-medium text-zinc-900">
              {localizeProcedure(report, lang)}
            </p>
          </div>
          <div>
            <p className="text-zinc-500">{t.coverageBasis}</p>
            <p className="mt-0.5 font-medium text-zinc-900">
              {schemeLabel(report.scheme, lang)}
            </p>
          </div>
          <div>
            <p className="text-zinc-500">{t.billSummary}</p>
            <p className="mt-0.5 font-medium text-zinc-900 tabular-nums">
              {t.billed} {formatINR(report.total_billed)} · {t.fair}{" "}
              {formatINR(report.total_fair)} · {t.disputed}{" "}
              {formatINR(report.total_overcharge)}
            </p>
          </div>
          <div>
            <p className="text-zinc-500">{t.claimReadiness}</p>
            <p className="mt-0.5 font-medium text-zinc-900 tabular-nums">
              {t.estimatedApproval} {liveApprovalChance}%
            </p>
          </div>
        </div>

        {flaggedItems.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-medium text-zinc-900">
              {t.disputedItemsHeading}
            </h3>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500">
                  <th className="py-2 pr-3 font-medium">{t.itemCol}</th>
                  <th className="py-2 pr-3 font-medium">{t.ruleBasisCol}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t.billed}</th>
                  <th className="py-2 text-right font-medium">{t.fair}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {flaggedItems.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-3 font-medium text-zinc-900">
                      {item.description}
                    </td>
                    <td className="py-2 pr-3 text-zinc-600">
                      {item.rule_citation}
                    </td>
                    <td className="py-2 pr-3 text-right text-zinc-500 tabular-nums">
                      {formatINR(item.billed_amount)}
                    </td>
                    <td className="py-2 text-right font-medium text-zinc-900 tabular-nums">
                      {formatINR(item.fair_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-6">
          <h3 className="mb-2 text-xs font-medium text-zinc-900">
            {t.supportingRecords}
          </h3>
          <ul className="divide-y divide-zinc-100 text-xs">
            {report.stg_checks.map((doc) => {
              const ready = attachedDocIds.has(doc.id);
              return (
                <li key={doc.id} className="flex items-center justify-between py-1.5">
                  <span className="text-zinc-700">{localizeDocName(doc, lang)}</span>
                  <span className={ready ? "text-emerald-700" : "text-zinc-400"}>
                    {ready ? t.attached : t.pending}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </motion.div>
    </motion.div>
  );
}
