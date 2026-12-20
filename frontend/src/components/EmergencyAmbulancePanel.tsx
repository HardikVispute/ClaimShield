"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Ambulance,
  Check,
  Copy,
  ExternalLink,
  PhoneCall,
  Share2,
  Siren,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  EASE_ORGANIC,
  getModalTransformOrigin,
  SPRING_CRISP,
  SPRING_TACTILE,
  SQUASH_TAP,
  type PointerOrigin,
} from "@/lib/motion";

interface EmergencyAmbulancePanelProps {
  mode?: "inline" | "modal";
  origin?: PointerOrigin;
  onClose?: () => void;
  coords?: { lat: number; lon: number } | null;
  locationLabel?: string;
}

export function EmergencyAmbulancePanel({
  mode = "inline",
  origin = null,
  onClose,
  coords = null,
  locationLabel,
}: EmergencyAmbulancePanelProps) {
  const { user, lang } = useApp();
  const [copiedSos, setCopiedSos] = useState(false);

  const med = user?.medical_profile;
  const locText = coords
    ? `https://maps.google.com/?q=${coords.lat.toFixed(5)},${coords.lon.toFixed(5)}`
    : locationLabel || med?.city || "Current location";

  const sosMessage = [
    lang === "hi"
      ? "आपातकालीन चिकित्सा सहायता की आवश्यकता है"
      : "URGENT MEDICAL HELP NEEDED",
    `${lang === "hi" ? "लोकेशन:" : "Location:"} ${locText}`,
    user ? `${lang === "hi" ? "मरीज:" : "Patient:"} ${user.name}` : null,
    med?.blood_group ? `Blood Group: ${med.blood_group}` : null,
    med?.allergies?.length ? `Allergies: ${med.allergies.join(", ")}` : null,
    med?.chronic_conditions?.length
      ? `Conditions: ${med.chronic_conditions.join(", ")}`
      : null,
    med?.emergency_contact_phone
      ? `Emergency Contact: ${med.emergency_contact_name || "Family"} (${med.emergency_contact_phone})`
      : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(sosMessage)}`;

  const savedPreview = [
    med?.blood_group ? `Blood ${med.blood_group}` : null,
    med?.allergies?.length ? `Allergies: ${med.allergies.slice(0, 2).join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const handleCopySos = async () => {
    try {
      await navigator.clipboard.writeText(sosMessage);
      setCopiedSos(true);
      setTimeout(() => setCopiedSos(false), 2200);
    } catch {
      // ignore clipboard error
    }
  };

  const secondaryServices = [
    {
      name: "Blinkit Ambulance",
      nameHi: "Blinkit एम्बुलेंस",
      sub: "Fast city dispatch",
      subHi: "तेज़ शहरी एम्बुलेंस",
      href: "https://blinkit.com/",
      badge: "APP",
      external: true,
    },
    {
      name: "RED.Health (ICU)",
      nameHi: "RED.Health (ICU)",
      sub: "ALS / ICU ambulance",
      subHi: "ICU / ALS निजी एम्बुलेंस",
      href: "tel:1800121911911",
      badge: "CALL",
      external: false,
    },
    {
      name: "Medulance",
      nameHi: "Medulance सेवा",
      sub: "GPS-tracked booking",
      subHi: "GPS ट्रैक्ड बुकिंग",
      href: "https://medulance.com/",
      badge: "BOOK",
      external: true,
    },
    {
      name: "102 Transfer",
      nameHi: "102 मरीज सेवा",
      sub: "Maternal & shift",
      subHi: "प्रसूति व स्थानांतरण",
      href: "tel:102",
      badge: "GOVT",
      external: false,
    },
  ];

  const innerContent = (
    <div className="space-y-4">
      {/* Calm Direct Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-rose-600 text-white shadow-[2px_2px_0px_#18181b]">
            <Ambulance className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-zinc-900">
              {lang === "hi"
                ? "तुरंत एम्बुलेंस और आपातकालीन मदद"
                : "Emergency Ambulance & Help"}
            </h2>
            <p className="text-xs text-zinc-600 sm:text-sm">
              {lang === "hi"
                ? "गंभीर हालत में पहले 108 या 112 पर कॉल करें"
                : "In a serious emergency, call 108 or 112 first"}
            </p>
          </div>
        </div>
        {mode === "modal" && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emergency modal"
            className="comic-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-zinc-900"
          >
            <X className="h-4 w-4" strokeWidth={2.2} />
          </button>
        )}
      </div>

      {/* Top 2 Giant Primary Call CTAs (Fitts's Law + Hick's Law) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <a
          href="tel:108"
          className="comic-btn flex min-h-[72px] items-center justify-between gap-3 rounded-2xl bg-rose-600 px-5 py-3.5 text-white hover:bg-rose-700"
        >
          <div>
            <p className="text-base font-bold leading-tight sm:text-lg">
              {lang === "hi" ? "108 एम्बुलेंस कॉल करें" : "Call 108 Ambulance"}
            </p>
            <p className="mt-0.5 text-xs text-rose-100">
              {lang === "hi"
                ? "मुफ़्त 24×7 सरकारी आपातकालीन सेवा"
                : "Free 24×7 Govt Emergency Ambulance"}
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-white text-rose-600">
            <PhoneCall className="h-5 w-5" strokeWidth={2.3} />
          </span>
        </a>

        <a
          href="tel:112"
          className="comic-btn flex min-h-[72px] items-center justify-between gap-3 rounded-2xl bg-amber-200 px-5 py-3.5 text-zinc-900 hover:bg-amber-300"
        >
          <div>
            <p className="text-base font-bold leading-tight sm:text-lg">
              {lang === "hi" ? "112 राष्ट्रीय SOS" : "Call 112 National SOS"}
            </p>
            <p className="mt-0.5 text-xs text-zinc-700">
              {lang === "hi"
                ? "तुरंत मेडिकल और पुलिस हेल्पलाइन"
                : "Immediate Medical & Police Helpline"}
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-white text-zinc-900">
            <PhoneCall className="h-5 w-5" strokeWidth={2.3} />
          </span>
        </a>
      </div>

      {/* High-Visibility Location & Medical ID Share Strip */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-emerald-100 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5 text-xs text-zinc-900 sm:text-sm">
          <Siren className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" strokeWidth={2.2} />
          <div>
            <p className="font-bold">
              {lang === "hi"
                ? "परिवार को लोकेशन और मेडिकल ID भेजें"
                : "Alert family with your location & Medical ID"}
            </p>
            {savedPreview && (
              <p className="mt-0.5 text-xs text-emerald-950">
                {lang === "hi" ? "शामिल जानकारी: " : "Includes: "}
                {savedPreview}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="comic-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800"
          >
            <Share2 className="h-3.5 w-3.5" />
            {lang === "hi" ? "WhatsApp पर भेजें" : "Send Location & Medical ID"}
          </a>
          <motion.button
            type="button"
            whileTap={SQUASH_TAP}
            transition={SPRING_CRISP}
            onClick={handleCopySos}
            className="comic-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-zinc-900"
          >
            {copiedSos ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                {lang === "hi" ? "कॉपी हुआ" : "Copied"}
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                {lang === "hi" ? "कॉपी करें" : "Copy SOS Info"}
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* Compact Private & Transfer Options */}
      <div>
        <p className="mb-2 text-xs font-bold text-zinc-600">
          {lang === "hi"
            ? "निजी और तेज़ शहरी एम्बुलेंस"
            : "Private & Fast City Ambulances"}
        </p>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {secondaryServices.map((svc) => (
            <a
              key={svc.name}
              href={svc.href}
              target={svc.external ? "_blank" : undefined}
              rel={svc.external ? "noopener noreferrer" : undefined}
              className="comic-card-sm flex items-center justify-between gap-2 bg-[#FAF9F7] p-3 hover:bg-white"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-zinc-900">
                  {lang === "hi" ? svc.nameHi : svc.name}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-zinc-600">
                  {lang === "hi" ? svc.subHi : svc.sub}
                </p>
              </div>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-900 bg-white text-zinc-900">
                {svc.external ? (
                  <ExternalLink className="h-3 w-3" strokeWidth={2} />
                ) : (
                  <PhoneCall className="h-3 w-3" strokeWidth={2} />
                )}
              </span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );

  if (mode === "modal") {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: EASE_ORGANIC }}
        onClick={onClose}
        className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
      >
        <motion.div
          onClick={(e) => e.stopPropagation()}
          style={{ transformOrigin: getModalTransformOrigin(origin) }}
          initial={{ opacity: 0, scale: 0.92, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 8 }}
          transition={SPRING_TACTILE}
          className="comic-card max-h-[90vh] w-full max-w-3xl overflow-y-auto bg-white p-5 sm:p-7"
        >
          {innerContent}
        </motion.div>
      </motion.div>
    );
  }

  return (
    <section className="comic-surface p-4 sm:p-6">{innerContent}</section>
  );
}
