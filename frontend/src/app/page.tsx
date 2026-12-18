"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { AppealDossierModal } from "@/components/AppealDossierModal";
import { AuditReportView } from "@/components/AuditReportView";
import { BillAnalyzingView } from "@/components/BillAnalyzingView";
import { BillUploadView } from "@/components/BillUploadView";
import { API_BASE, useApp } from "@/context/AppContext";
import { UI_COPY } from "@/lib/i18n";
import type { PointerOrigin } from "@/lib/motion";
import type {
  AuditReport,
  ChatMsg,
  SavedAuditDetail,
  SchemeType,
} from "@/types/audit";

const ACTIVE_AUDIT_KEY = "claimshield_active_audit";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function ClaimShieldHome() {
  const {
    token,
    user,
    isBooting,
    lang,
    scheme,
    setScheme,
    roomLimit,
    setRoomLimit,
    refreshSavedAudits,
  } = useApp();

  const [isRestoring, setIsRestoring] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [isUpdatingScheme, setIsUpdatingScheme] = useState(false);
  const [analysisLabel, setAnalysisLabel] = useState("Hospital bill");
  const [analysisStep, setAnalysisStep] = useState(0);
  const [report, setReport] = useState<AuditReport | null>(null);
  const [initialChat, setInitialChat] = useState<ChatMsg[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [attachedDocIds, setAttachedDocIds] = useState<Set<string>>(new Set());
  const [letterOpen, setLetterOpen] = useState(false);
  const [letterOrigin, setLetterOrigin] = useState<PointerOrigin>(null);

  const syncUrlAndStorage = (auditId: string | null) => {
    if (typeof window === "undefined") return;
    if (auditId) {
      sessionStorage.setItem(ACTIVE_AUDIT_KEY, auditId);
      window.history.replaceState(
        null,
        "",
        `/?audit=${encodeURIComponent(auditId)}`
      );
    } else {
      sessionStorage.removeItem(ACTIVE_AUDIT_KEY);
      window.history.replaceState(null, "", "/");
    }
  };

  const applyReport = useCallback(
    (
      rep: AuditReport,
      customAttached?: string[],
      customChat?: ChatMsg[]
    ) => {
      setReport(rep);
      setScheme(rep.scheme);
      setRoomLimit(rep.policy_room_limit);
      setAttachedDocIds(
        new Set(
          customAttached ??
            rep.stg_checks.filter((d) => d.present).map((d) => d.id)
        )
      );
      setInitialChat(customChat || []);
      syncUrlAndStorage(rep.audit_id);
    },
    [setRoomLimit, setScheme]
  );

  const clearActiveReport = () => {
    setReport(null);
    setInitialChat([]);
    setErrorMsg(null);
    syncUrlAndStorage(null);
  };

  useEffect(() => {
    if (isBooting || typeof window === "undefined") return;
    const urlAudit = new URLSearchParams(window.location.search).get("audit");
    const sessionAudit = sessionStorage.getItem(ACTIVE_AUDIT_KEY);
    const auditToRestore = urlAudit || sessionAudit;

    if (!auditToRestore) {
      setIsRestoring(false);
      return;
    }

    const restore = async () => {
      try {
        const headers: Record<string, string> = {};
        if (token) headers["X-Session-Token"] = token;
        const res = await fetch(
          `${API_BASE}/api/audits/${encodeURIComponent(auditToRestore)}`,
          { headers }
        );
        if (res.ok) {
          const detail: SavedAuditDetail = await res.json();
          applyReport(
            detail.report,
            detail.attached_doc_ids,
            detail.chat_history
          );
        } else {
          syncUrlAndStorage(null);
        }
      } catch {
        syncUrlAndStorage(null);
      } finally {
        setIsRestoring(false);
      }
    };

    restore();
  }, [applyReport, isBooting, token]);

  const fetchAuditForFile = async (
    file: File,
    targetScheme: SchemeType,
    targetRoomLimit: number
  ): Promise<AuditReport> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("scheme", targetScheme);
    formData.append("policy_room_limit", String(targetRoomLimit));

    const headers: Record<string, string> = {};
    if (token) headers["X-Session-Token"] = token;

    const res = await fetch(`${API_BASE}/api/audit/upload`, {
      method: "POST",
      headers,
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Could not read this bill file.");
    }
    return data as AuditReport;
  };

  const fetchAuditForText = async (
    rawText: string,
    targetScheme: SchemeType,
    targetRoomLimit: number
  ): Promise<AuditReport> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) headers["X-Session-Token"] = token;

    const res = await fetch(`${API_BASE}/api/audit/stream`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        raw_text: rawText,
        scheme: targetScheme,
        policy_room_limit: targetRoomLimit,
      }),
    });
    if (!res.ok || !res.body) {
      throw new Error("Could not check the bill right now.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let receivedReport: AuditReport | null = null;
    let streamError: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";

      for (const frame of frames) {
        if (!frame.trim()) continue;
        let eventName = "message";
        const dataLines: string[] = [];
        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) eventName = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        const rawJson = dataLines.join("\n");
        if (!rawJson) continue;
        try {
          const parsed = JSON.parse(rawJson);
          if (eventName === "report") receivedReport = parsed as AuditReport;
          if (eventName === "error") streamError = parsed.message;
        } catch {
          // ignore partial frame
        }
      }
    }

    if (streamError) throw new Error(streamError);
    if (!receivedReport) throw new Error("Could not extract items from this bill.");
    return receivedReport;
  };

  const runPacedSequence = async <T,>(
    label: string,
    task: () => Promise<T>
  ): Promise<T> => {
    setAnalysisLabel(label);
    setAnalysisStep(0);
    setIsChecking(true);
    setErrorMsg(null);

    const stepTimers = [
      setTimeout(() => setAnalysisStep(1), 950),
      setTimeout(() => setAnalysisStep(2), 1950),
      setTimeout(() => setAnalysisStep(3), 2950),
    ];

    try {
      const [result] = await Promise.all([task(), sleep(3800)]);
      return result;
    } finally {
      stepTimers.forEach(clearTimeout);
    }
  };

  const handleUploadFile = async (file: File) => {
    try {
      const rep = await runPacedSequence(file.name, () =>
        fetchAuditForFile(file, scheme, roomLimit)
      );
      applyReport(rep);
      await refreshSavedAudits(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not check this file.");
    } finally {
      setIsChecking(false);
    }
  };

  const handleSubmitRawText = async (rawText: string) => {
    try {
      const rep = await runPacedSequence("Pasted hospital bill", () =>
        fetchAuditForText(rawText, scheme, roomLimit)
      );
      applyReport(rep);
      await refreshSavedAudits(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Check failed.");
    } finally {
      setIsChecking(false);
    }
  };

  const handleSwitchReportScheme = async (newScheme: SchemeType) => {
    if (newScheme === scheme || !report || isUpdatingScheme) return;
    setScheme(newScheme);
    setIsUpdatingScheme(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["X-Session-Token"] = token;
      const res = await fetch(
        `${API_BASE}/api/audits/${encodeURIComponent(report.audit_id)}/recheck`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            scheme: newScheme,
            policy_room_limit: roomLimit,
          }),
        }
      );
      if (res.ok) {
        const updated: AuditReport = await res.json();
        applyReport(updated, Array.from(attachedDocIds), initialChat);
        await refreshSavedAudits(token);
      }
    } catch {
      // keep existing report if switch fails
    } finally {
      setIsUpdatingScheme(false);
    }
  };

  const handleToggleDoc = (id: string) => {
    setAttachedDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);

      if (report) {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (token) headers["X-Session-Token"] = token;
        fetch(`${API_BASE}/api/audits/${report.audit_id}/docs`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ attached_doc_ids: Array.from(next) }),
        }).catch(() => {});
      }

      return next;
    });
  };

  const liveApprovalChance = useMemo(() => {
    if (!report) return 0;
    const addedReduction = report.stg_checks
      .filter((d) => !d.present && attachedDocIds.has(d.id))
      .reduce((acc, d) => acc + d.risk_impact, 0);
    const removedPenalty = report.stg_checks
      .filter((d) => d.present && !attachedDocIds.has(d.id))
      .reduce((acc, d) => acc + d.risk_impact, 0);

    const rejectionRisk = Math.max(
      report.optimized_rejection_risk,
      Math.min(96, report.initial_rejection_risk - addedReduction + removedPenalty)
    );
    return Math.max(5, Math.min(95, 100 - rejectionRisk));
  }, [report, attachedDocIds]);

  const t = UI_COPY[lang];

  return (
    <>
      {isBooting || isRestoring ? (
        <div className="mx-auto max-w-xl pt-16 text-center text-xs text-zinc-400">
          {t.loading}
        </div>
      ) : isChecking ? (
        <BillAnalyzingView
          lang={lang}
          sourceLabel={analysisLabel}
          activeStep={analysisStep}
        />
      ) : !report ? (
        <BillUploadView
          lang={lang}
          scheme={scheme}
          roomLimit={roomLimit}
          user={user}
          onChangeScheme={setScheme}
          onChangeRoomLimit={setRoomLimit}
          onUploadFile={handleUploadFile}
          onSubmitRawText={handleSubmitRawText}
          isChecking={isChecking}
          errorMsg={errorMsg}
        />
      ) : (
        <AuditReportView
          report={report}
          lang={lang}
          activeScheme={scheme}
          isUpdatingScheme={isUpdatingScheme}
          attachedDocIds={attachedDocIds}
          liveApprovalChance={liveApprovalChance}
          initialChatMessages={initialChat}
          sessionToken={token}
          canSwitchScheme={true}
          onChangeScheme={handleSwitchReportScheme}
          onToggleDoc={handleToggleDoc}
          onReset={clearActiveReport}
          onOpenLetter={(origin) => {
            setLetterOrigin(origin ?? null);
            setLetterOpen(true);
          }}
        />
      )}

      <AnimatePresence>
        {letterOpen && report && (
          <AppealDossierModal
            key="appeal-dossier-modal"
            lang={lang}
            report={report}
            attachedDocIds={attachedDocIds}
            liveApprovalChance={liveApprovalChance}
            origin={letterOrigin}
            onClose={() => setLetterOpen(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
