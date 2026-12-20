"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Download,
  FileText,
  FolderHeart,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { API_BASE, useApp } from "@/context/AppContext";
import { downloadAuthenticatedFile } from "@/lib/download";
import { schemeLabel, UI_COPY } from "@/lib/i18n";
import {
  capturePointerOrigin,
  EASE_ORGANIC,
  setPointerOriginVars,
  SPRING_CRISP,
  SPRING_TACTILE,
  SQUASH_TAP,
} from "@/lib/motion";
import type { MedicalDocumentItem } from "@/types/audit";

const DOC_CATEGORIES = [
  "Lab Report",
  "Prescription",
  "Discharge Summary",
  "Scan / X-Ray",
  "Insurance Policy",
  "Hospital Bill",
  "Other",
];

function formatINR(val: number): string {
  return "₹" + Math.round(val).toLocaleString("en-IN");
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function VaultPage() {
  const {
    user,
    token,
    isBooting,
    lang,
    savedAudits,
    refreshSavedAudits,
    openAuthModal,
  } = useApp();
  const t = UI_COPY[lang];

  const [tab, setTab] = useState<"bills" | "docs">("bills");
  const [query, setQuery] = useState("");
  const [documents, setDocuments] = useState<MedicalDocumentItem[]>([]);
  const [catFilter, setCatFilter] = useState<string>("All");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Upload document form state
  const fileRef = useRef<HTMLInputElement>(null);
  const [docTitle, setDocTitle] = useState("");
  const [docCategory, setDocCategory] = useState("Lab Report");
  const [docHospital, setDocHospital] = useState("");
  const [docDate, setDocDate] = useState("");
  const [docNotes, setDocNotes] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadDocuments = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/api/documents`, {
        headers: { "X-Session-Token": token },
      });
      if (res.ok) {
        const data = await res.json();
        setDocuments(data.documents || []);
      }
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      loadDocuments();
    }
  }, [loadDocuments, token]);

  const filteredAudits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedAudits;
    return savedAudits.filter(
      (a) =>
        a.hospital_name.toLowerCase().includes(q) ||
        a.procedure_name.toLowerCase().includes(q) ||
        a.source_name.toLowerCase().includes(q)
    );
  }, [query, savedAudits]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (catFilter !== "All" && d.category !== catFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.filename.toLowerCase().includes(q) ||
        (d.hospital_name || "").toLowerCase().includes(q)
      );
    });
  }, [catFilter, documents, query]);

  const totals = useMemo(() => {
    return savedAudits.reduce(
      (acc, a) => ({
        billed: acc.billed + a.total_billed,
        saved: acc.saved + a.total_overcharge,
      }),
      { billed: 0, saved: 0 }
    );
  }, [savedAudits]);

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !docFile || !docTitle.trim()) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", docFile);
      fd.append("title", docTitle.trim());
      fd.append("category", docCategory);
      if (docHospital.trim()) fd.append("hospital_name", docHospital.trim());
      if (docDate) fd.append("doc_date", docDate);
      if (docNotes.trim()) fd.append("notes", docNotes.trim());

      const res = await fetch(`${API_BASE}/api/documents/upload`, {
        method: "POST",
        headers: { "X-Session-Token": token },
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Upload failed.");
      }
      setDocTitle("");
      setDocHospital("");
      setDocDate("");
      setDocNotes("");
      setDocFile(null);
      if (fileRef.current) fileRef.current.value = "";
      await loadDocuments();
      setStatusMsg("Document saved securely to your vault.");
      setTimeout(() => setStatusMsg(null), 3000);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAudit = async (auditId: string) => {
    if (!token) return;
    const res = await fetch(
      `${API_BASE}/api/audits/${encodeURIComponent(auditId)}`,
      { method: "DELETE", headers: { "X-Session-Token": token } }
    );
    if (res.ok) await refreshSavedAudits(token);
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!token) return;
    const res = await fetch(
      `${API_BASE}/api/documents/${encodeURIComponent(docId)}`,
      { method: "DELETE", headers: { "X-Session-Token": token } }
    );
    if (res.ok) await loadDocuments();
  };

  const triggerDownload = async (key: string, url: string, fallback: string) => {
    setDownloadingId(key);
    try {
      await downloadAuthenticatedFile(url, fallback, token);
    } finally {
      setDownloadingId(null);
    }
  };

  if (isBooting) {
    return (
      <div className="mx-auto max-w-5xl pt-16 text-center text-xs text-zinc-400">
        {t.loading}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl pt-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_ORGANIC }}
          className="comic-card p-7 text-center sm:p-10"
        >
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-zinc-900 bg-sky-100 text-zinc-900">
            <FolderHeart className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-2xl font-bold text-zinc-900">
            Medical Bills & Documents Vault
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-zinc-600">
            Sign in to permanently store all uploaded hospital bills, official ClaimShield audit PDFs, lab reports, prescriptions, and insurance policies—ready to download anytime.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <motion.button
              type="button"
              whileTap={SQUASH_TAP}
              transition={SPRING_TACTILE}
              onPointerDown={setPointerOriginVars}
              onClick={(e) => openAuthModal(capturePointerOrigin(e))}
              className="comic-btn origin-surface min-h-[42px] rounded-xl bg-amber-200 px-5 py-2.5 text-sm font-bold text-zinc-900"
            >
              {t.signIn}
            </motion.button>
            <Link
              href="/"
              className="comic-btn inline-flex min-h-[42px] items-center rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-900"
            >
              Check a Bill
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 md:space-y-6">
      <div className="px-3.5 sm:px-0">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          {lang === "hi" ? "आपके बिल और मेडिकल कागज़" : "Your Bills & Health Files"}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          {lang === "hi"
            ? "सभी जांचे गए अस्पताल बिल, आधिकारिक रिपोर्ट PDF, पर्चे और जांच रिपोर्ट कभी भी डाउनलोड करें।"
            : "Download your checked hospital bills, official PDF reports, prescriptions, lab reports, and policy files anytime."}
        </p>
      </div>

      {/* KPI Strip (Total You Can Save Spotlight) */}
      <div className="grid grid-cols-1 gap-3 px-3.5 sm:grid-cols-3 sm:gap-4 sm:px-0">
        <div className="comic-card-sm flex flex-col justify-center bg-white p-4 sm:p-5">
          <p className="text-xs font-bold text-zinc-600">
            {lang === "hi" ? "जांचे गए बिल" : "Bills Checked"}
          </p>
          <p className="mt-1 text-3xl font-black text-zinc-900 tabular-nums">
            {savedAudits.length}
          </p>
        </div>
        <div className="comic-card-sm flex flex-col justify-center bg-sky-100 p-4 sm:p-5">
          <p className="text-xs font-bold text-zinc-900">
            {lang === "hi" ? "सुरक्षित मेडिकल फ़ाइलें" : "Saved Health Files"}
          </p>
          <p className="mt-1 text-3xl font-black text-zinc-900 tabular-nums">
            {documents.length}
          </p>
        </div>
        <div className="comic-card bg-emerald-200 p-4 sm:p-5">
          <p className="text-xs font-extrabold uppercase tracking-wide text-emerald-950">
            {lang === "hi" ? "कुल संभावित बचत" : "Total You Can Save"}
          </p>
          <p className="mt-1 text-3xl font-black tracking-tight text-zinc-900 tabular-nums sm:text-4xl">
            {formatINR(totals.saved)}
          </p>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 sm:px-0">
        <div className="inline-flex rounded-xl border-2 border-zinc-900 bg-white p-1 text-xs shadow-[2px_2px_0px_#18181b]">
          {(
            [
              ["bills", `Audited Bills (${savedAudits.length})`],
              ["docs", `Medical Documents (${documents.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3.5 py-1.5 font-bold transition-colors ${
                tab === id
                  ? "border border-zinc-900 bg-amber-200 text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search hospital, report, or title..."
            className="comic-input min-h-[38px] w-full pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      {tab === "bills" ? (
        <section className="comic-surface p-4 sm:p-7">
          {filteredAudits.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-zinc-600">
                No audited bills saved yet.
              </p>
              <Link
                href="/"
                className="comic-btn mt-4 inline-flex min-h-[40px] items-center rounded-xl bg-amber-200 px-5 py-2 text-xs font-bold text-zinc-900"
              >
                Upload & Check Your First Bill
              </Link>
            </div>
          ) : (
            <div className="divide-y-2 divide-zinc-100">
              {filteredAudits.map((item) => (
                <div
                  key={item.audit_id}
                  className="flex flex-col justify-between gap-4 py-4 lg:flex-row lg:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/?audit=${encodeURIComponent(item.audit_id)}`}
                      className="text-sm font-bold text-zinc-900 hover:underline"
                    >
                      {item.hospital_name}
                    </Link>
                    <p className="mt-0.5 text-xs text-zinc-600">
                      {item.procedure_name} · {schemeLabel(item.scheme, lang)} ·{" "}
                      {item.source_name}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-zinc-800 tabular-nums">
                      Billed {formatINR(item.total_billed)} · Fair{" "}
                      {formatINR(item.total_fair)} ·{" "}
                      <span className="text-emerald-700">
                        Save {formatINR(item.total_overcharge)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={downloadingId === `pdf-${item.audit_id}`}
                      onClick={() =>
                        triggerDownload(
                          `pdf-${item.audit_id}`,
                          `${API_BASE}/api/audits/${encodeURIComponent(item.audit_id)}/pdf`,
                          `ClaimShield_Official_Report_${item.audit_id}.pdf`
                        )
                      }
                      className="comic-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-amber-200 px-3 py-1 text-xs font-bold text-zinc-900"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {downloadingId === `pdf-${item.audit_id}` ? "Preparing..." : "Official PDF"}
                    </button>

                    {item.has_original_file && (
                      <button
                        type="button"
                        disabled={downloadingId === `orig-${item.audit_id}`}
                        onClick={() =>
                          triggerDownload(
                            `orig-${item.audit_id}`,
                            `${API_BASE}/api/audits/${encodeURIComponent(item.audit_id)}/original`,
                            item.source_name
                          )
                        }
                        className="comic-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-white px-3 py-1 text-xs font-bold text-zinc-900"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Original Bill
                      </button>
                    )}

                    <Link
                      href={`/?audit=${encodeURIComponent(item.audit_id)}`}
                      className="comic-btn inline-flex min-h-[34px] items-center rounded-xl bg-white px-3 py-1 text-xs font-bold text-zinc-900"
                    >
                      Open
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleDeleteAudit(item.audit_id)}
                      aria-label="Delete saved bill"
                      className="comic-btn inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-rose-50 text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="space-y-6">
          {/* Upload Medical Record Form */}
          <form onSubmit={handleUploadDoc} className="comic-surface p-4 sm:p-6">
            <h2 className="text-sm font-bold text-zinc-900">
              Upload a medical document to your Vault
            </h2>
            <p className="mt-0.5 text-xs text-zinc-600">
              Store prescriptions, blood/lab reports, discharge summaries, X-Rays, or policy PDFs for instant future access & download.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document title (e.g. ECG Report)"
                className="comic-input min-h-[38px] px-3"
              />
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="comic-input min-h-[38px] px-2.5"
              >
                {DOC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={docHospital}
                onChange={(e) => setDocHospital(e.target.value)}
                placeholder="Hospital / Lab (optional)"
                className="comic-input min-h-[38px] px-3"
              />
              <input
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="comic-input min-h-[38px] px-2.5"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <input
                ref={fileRef}
                type="file"
                required
                accept=".pdf,.png,.jpg,.jpeg,.txt,.csv"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="text-xs text-zinc-700"
              />
              <motion.button
                type="submit"
                disabled={uploading || !docFile || !docTitle.trim()}
                whileTap={SQUASH_TAP}
                transition={SPRING_CRISP}
                className="comic-btn ml-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 py-1.5 text-xs font-bold text-zinc-900 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Save to Vault"}
              </motion.button>
            </div>
            {statusMsg && (
              <p className="mt-2.5 text-xs font-bold text-emerald-800">{statusMsg}</p>
            )}
          </form>

          {/* Category Filters */}
          <div className="flex flex-wrap gap-1.5 px-3.5 sm:px-0">
            {["All", ...DOC_CATEGORIES].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`rounded-full border-2 border-zinc-900 px-3 py-1 text-xs font-bold ${
                  catFilter === c
                    ? "bg-amber-200 text-zinc-900 shadow-[2px_2px_0px_#18181b]"
                    : "bg-white text-zinc-700"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <section className="comic-surface p-4 sm:p-6">
            {filteredDocs.length === 0 ? (
              <p className="py-8 text-center text-xs font-medium text-zinc-500">
                No documents found in this category yet.
              </p>
            ) : (
              <div className="divide-y-2 divide-zinc-100">
                {filteredDocs.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-zinc-900">
                          {d.title}
                        </span>
                        <span className="rounded-full border border-zinc-900 bg-sky-100 px-2 py-0.5 text-[10px] font-bold">
                          {d.category}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {d.filename} · {formatSize(d.size_bytes)}
                        {d.hospital_name ? ` · ${d.hospital_name}` : ""}
                        {d.doc_date ? ` · ${d.doc_date}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={downloadingId === d.id}
                        onClick={() =>
                          triggerDownload(
                            d.id,
                            `${API_BASE}/api/documents/${encodeURIComponent(d.id)}/download`,
                            d.filename
                          )
                        }
                        className="comic-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-amber-200 px-3 py-1 text-xs font-bold text-zinc-900"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(d.id)}
                        className="comic-btn inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-rose-50 text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
