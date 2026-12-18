"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Calculator, Search, ShieldCheck } from "lucide-react";
import { API_BASE, useApp } from "@/context/AppContext";
import { EASE_ORGANIC } from "@/lib/motion";
import type { OfficialRatesData } from "@/types/audit";

function formatINR(val: number): string {
  return "₹" + Math.round(val).toLocaleString("en-IN");
}

export default function PriceGuidePage() {
  const { lang, roomLimit } = useApp();
  const [rates, setRates] = useState<OfficialRatesData | null>(null);
  const [query, setQuery] = useState("");

  // Interactive Room-Rent Proportionate Deduction Calculator
  const [policyCap, setPolicyCap] = useState<number>(5000);
  const [actualRoom, setActualRoom] = useState<number>(8500);
  const [nonDrugBill, setNonDrugBill] = useState<number>(140000);

  useEffect(() => {
    if (roomLimit && roomLimit < 50000) {
      setPolicyCap(roomLimit);
    }
  }, [roomLimit]);

  useEffect(() => {
    fetch(`${API_BASE}/api/rates`)
      .then((r) => r.json())
      .then((d: OfficialRatesData) => setRates(d))
      .catch(() => {});
  }, []);

  const deductionCalc = useMemo(() => {
    if (actualRoom <= policyCap) {
      return { pctLoss: 0, extraOutOfPocket: 0 };
    }
    const pct = (actualRoom - policyCap) / actualRoom;
    return {
      pctLoss: Math.round(pct * 100),
      extraOutOfPocket: Math.round(nonDrugBill * pct),
    };
  }, [actualRoom, nonDrugBill, policyCap]);

  const q = query.trim().toLowerCase();

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 md:space-y-8">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: EASE_ORGANIC }}
        className="comic-surface p-4 sm:p-8"
      >
        <span className="comic-pill inline-flex items-center gap-1.5 bg-emerald-100 px-3 py-1 text-xs font-bold text-zinc-900">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
          {lang === "hi"
            ? "भारत सरकार (NPPA) व IRDAI नियम गाइड"
            : "Official NPPA Price Caps & IRDAI Patient Rights"}
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          {lang === "hi"
            ? "अस्पताल की उचित कीमत और बीमा नियम गाइड"
            : "Hospital Fair Price Guide & Room-Cap Calculator"}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-600">
          {lang === "hi"
            ? "जांचें कि सरकार ने स्टेंट और घुटने के इम्प्लांट की अधिकतम कीमत कितनी तय की है, किन वस्तुओं का शुल्क अस्पताल अलग से नहीं ले सकता और कमरा किराया सीमा पार करने पर कितनी कटौती हो सकती है।"
            : "Check statutory price ceilings set by NPPA, hospital consumables that insurers disallow under IRDAI List-I rules, package benchmarks across Private, CGHS & Ayushman Bharat, and calculate your room-rent proportionate deduction risk before admission."}
        </p>

        <div className="relative mt-5 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === "hi"
                ? "स्टेंट, दस्ताने, एंजियोप्लास्टी या डेंगू खोजें..."
                : "Search stent, gloves, angioplasty, dengue..."
            }
            className="comic-input min-h-[42px] w-full pl-10 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400"
          />
        </div>
      </motion.section>

      {/* Interactive Room-Rent Proportionate Deduction Calculator */}
      <section className="comic-surface p-4 sm:p-8">
        <div className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-zinc-700" />
          <h2 className="text-base font-medium text-zinc-900">
            {lang === "hi"
              ? "कमरा किराया अनुपातिक कटौती कैलकुलेटर"
              : "Room-Rent Proportionate Deduction Calculator"}
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-zinc-600">
          {lang === "hi"
            ? "यदि आप अपनी पॉलिसी सीमा से महंगा कमरा चुनते हैं, तो कई बीमा कंपनियाँ केवल कमरे के अंतर को नहीं बल्कि सर्जन, ओटी और जांच शुल्कों में भी उसी अनुपात से कटौती करती हैं।"
            : "If you choose a room costlier than your policy's daily room limit, insurers often cut linked surgeon, OT, and diagnostic charges by the exact same percentage."}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 text-xs lg:col-span-7">
            <div>
              <div className="flex justify-between font-medium text-zinc-800">
                <span>
                  {lang === "hi" ? "पॉलिसी दैनिक कमरा सीमा" : "Policy Daily Room Limit"}
                </span>
                <span className="tabular-nums">{formatINR(policyCap)} / day</span>
              </div>
              <input
                type="range"
                min={2000}
                max={15000}
                step={500}
                value={policyCap}
                onChange={(e) => setPolicyCap(Number(e.target.value))}
                className="mt-2 w-full accent-zinc-900"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-zinc-800">
                <span>
                  {lang === "hi" ? "अस्पताल का कमरा किराया" : "Hospital Room Rent Chosen"}
                </span>
                <span className="tabular-nums">{formatINR(actualRoom)} / day</span>
              </div>
              <input
                type="range"
                min={2000}
                max={20000}
                step={500}
                value={actualRoom}
                onChange={(e) => setActualRoom(Number(e.target.value))}
                className="mt-2 w-full accent-zinc-900"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium text-zinc-800">
                <span>
                  {lang === "hi"
                    ? "अनुमानित सर्जन, ओटी और प्रक्रिया बिल"
                    : "Linked Surgeon, OT & Procedure Charges"}
                </span>
                <span className="tabular-nums">{formatINR(nonDrugBill)}</span>
              </div>
              <input
                type="range"
                min={20000}
                max={400000}
                step={5000}
                value={nonDrugBill}
                onChange={(e) => setNonDrugBill(Number(e.target.value))}
                className="mt-2 w-full accent-zinc-900"
              />
            </div>
          </div>

          <div
            className={`comic-card-sm flex flex-col justify-center p-5 lg:col-span-5 ${
              deductionCalc.pctLoss > 0
                ? "bg-amber-100"
                : "bg-emerald-100"
            }`}
          >
            <p className="text-xs text-zinc-600">
              {lang === "hi"
                ? "अनुमानित अनुपातिक बीमा कटौती"
                : "Estimated Linked Bill Deduction"}
            </p>
            <p
              className={`mt-1 text-3xl font-medium tracking-tight tabular-nums ${
                deductionCalc.pctLoss > 0 ? "text-amber-800" : "text-emerald-800"
              }`}
            >
              {deductionCalc.pctLoss > 0
                ? `-${formatINR(deductionCalc.extraOutOfPocket)}`
                : "₹0 (Safe)"}
            </p>
            <p className="mt-1 text-xs font-medium text-zinc-700">
              {deductionCalc.pctLoss > 0
                ? lang === "hi"
                  ? `बीमा कंपनी जुड़े हुए शुल्कों में लगभग ${deductionCalc.pctLoss}% तक की कटौती कर सकती है।`
                  : `Insurer may disallow ~${deductionCalc.pctLoss}% of linked procedure fees.`
                : lang === "hi"
                  ? "आपकी कमरा श्रेणी पॉलिसी सीमा के भीतर सुरक्षित है।"
                  : "Room tariff is within your policy cap—no proportionate deduction applies."}
            </p>
          </div>
        </div>
      </section>

      {rates && (
        <>
          {/* NPPA Price Ceilings */}
          <section className="space-y-3 px-3.5 sm:px-0">
            <h2 className="text-base font-medium text-zinc-900">
              {lang === "hi"
                ? "NPPA सरकारी अधिकतम मूल्य सीमा"
                : "NPPA Statutory Medical Device Price Ceilings"}
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {rates.nppa_caps
                .filter(
                  (c) =>
                    !q ||
                    c.item.toLowerCase().includes(q) ||
                    c.citation.toLowerCase().includes(q)
                )
                .map((cap) => (
                  <div
                    key={cap.citation}
                    className="comic-card-sm p-5"
                  >
                    <p className="text-xs text-zinc-500">Official NPPA Cap</p>
                    <p className="mt-1 text-sm font-medium text-zinc-900">
                      {cap.item}
                    </p>
                    <p className="mt-2 text-2xl font-medium text-emerald-700 tabular-nums">
                      {formatINR(cap.ceiling_inr)}
                    </p>
                    <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                      {cap.citation}
                    </p>
                  </div>
                ))}
            </div>
          </section>

          {/* Procedure Rate Comparison Table */}
          <section className="comic-surface overflow-hidden">
            <div className="border-b border-zinc-200 p-5 sm:p-6">
              <h2 className="text-base font-medium text-zinc-900">
                {lang === "hi"
                  ? "योजना के अनुसार मानक पैकेज दर तुलना"
                  : "Standard Procedure Rate Comparison by Coverage"}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#FAF9F7] text-zinc-500">
                    <th className="px-5 py-3 font-medium">
                      {lang === "hi" ? "उपचार / प्रक्रिया" : "Procedure"}
                    </th>
                    <th className="px-5 py-3 font-medium">ICD-10 / PM-JAY</th>
                    <th className="px-5 py-3 text-right font-medium">Private Fair</th>
                    <th className="px-5 py-3 text-right font-medium">CGHS</th>
                    <th className="px-5 py-3 text-right font-medium">PM-JAY Package</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {rates.procedures
                    .filter(
                      (p) =>
                        !q ||
                        p.procedure_name.toLowerCase().includes(q) ||
                        p.pmjay_code.toLowerCase().includes(q)
                    )
                    .map((p) => (
                      <tr key={p.key} className="hover:bg-zinc-50/70">
                        <td className="px-5 py-3.5 font-medium text-zinc-900">
                          {lang === "hi" && p.procedure_name_hi
                            ? p.procedure_name_hi
                            : p.procedure_name}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-zinc-500">
                          {p.icd10_code} · {p.pmjay_code}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-zinc-900 tabular-nums">
                          {formatINR(p.private_fair_cap)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-zinc-700 tabular-nums">
                          {formatINR(p.cghs_cap)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-emerald-700 tabular-nums">
                          {formatINR(p.pmjay_package_cap)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* IRDAI Non-Payables */}
          <section className="comic-surface p-4 sm:p-7">
            <h2 className="text-base font-medium text-zinc-900">
              {lang === "hi"
                ? "IRDAI नियम: अलग से न जुड़ने वाले अस्पताल शुल्क"
                : "IRDAI Non-Billable Supplies & Overhead Items"}
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              {lang === "hi"
                ? "ये वस्तुएं कमरे या सर्जरी पैकेज में शामिल मानी जाती हैं; इनका अलग शुल्क बिल में नहीं जुड़ना चाहिए।"
                : "Usually bundled in standard room/OT tariffs and flagged as non-payable when billed separately."}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
              {rates.irdai_non_payables
                .filter(
                  (it) =>
                    !q ||
                    it.item.toLowerCase().includes(q) ||
                    it.citation.toLowerCase().includes(q)
                )
                .map((it) => (
                  <div
                    key={it.citation}
                    className="rounded-xl border border-zinc-200 bg-[#FAF9F7] px-3.5 py-2.5 text-xs"
                  >
                    <p className="font-medium text-zinc-900">{it.item}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">{it.citation}</p>
                  </div>
                ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
