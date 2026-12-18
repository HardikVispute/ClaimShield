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
      ? "आपातकालीन चिकित्सा सहायता की आवश्यकता है!"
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

  const handleCopySos = async () => {
    try {
      await navigator.clipboard.writeText(sosMessage);
      setCopiedSos(true);
      setTimeout(() => setCopiedSos(false), 2200);
    } catch {
      // ignore clipboard error
    }
  };

  const services = [
    {
      name: "108 Govt Ambulance",
      nameHi: "108 सरकारी एम्बुलेंस",
      sub: "Free 24x7 Emergency EMS",
      subHi: "मुफ़्त 24x7 आपातकालीन सेवा",
      href: "tel:108",
      badge: "FREE",
      bg: "bg-rose-100",
      external: false,
    },
    {
      name: "112 National SOS",
      nameHi: "112 राष्ट्रीय आपातकाल",
      sub: "Unified Medical & Police",
      subHi: "तुरंत मेडिकल व पुलिस मदद",
      href: "tel:112",
      badge: "24x7",
      bg: "bg-amber-100",
      external: false,
    },
    {
      name: "Blinkit Ambulance",
      nameHi: "Blinkit एम्बुलेंस",
      sub: "Quick city BLS dispatch",
      subHi: "तेज़ शहरी BLS एम्बुलेंस",
      href: "https://blinkit.com/",
      badge: "APP",
      bg: "bg-yellow-200",
      external: true,
    },
    {
      name: "RED.Health",
      nameHi: "RED.Health एम्बुलेंस",
      sub: "ICU / ALS Private Dispatch",
      subHi: "ICU / ALS निजी एम्बुलेंस",
      href: "tel:1800121911911",
      badge: "ALS/ICU",
      bg: "bg-sky-100",
      external: false,
    },
    {
      name: "Medulance",
      nameHi: "Medulance सेवा",
      sub: "GPS-tracked private booking",
      subHi: "GPS ट्रैक्ड एम्बुलेंस बुकिंग",
      href: "https://medulance.com/",
      badge: "BOOK",
      bg: "bg-emerald-100",
      external: true,
    },
    {
      name: "102 Patient Transfer",
      nameHi: "102 मरीज एम्बुलेंस",
      sub: "Maternal & hospital shift",
      subHi: "प्रसूति व अस्पताल स्थानांतरण",
      href: "tel:102",
      badge: "GOVT",
      bg: "bg-violet-100",
      external: false,
    },
  ];

  const innerContent = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-rose-400 text-zinc-900 shadow-[2px_2px_0px_#18181b]">
            <Ambulance className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div>
            <h2 className="text-base font-bold text-zinc-900">
              {lang === "hi"
                ? "आपातकालीन एम्बुलेंस और SOS सहायता"
                : "Emergency Ambulance & Quick Dispatch"}
            </h2>
            <p className="text-xs text-zinc-600">
              {lang === "hi"
                ? "सरकारी 108/112, Blinkit, RED.Health और परिवार को लाइव लोकेशन भेजने के लिए एक टैप करें।"
                : "One-tap call or dispatch via 108/112, Blinkit, RED.Health, Medulance, or share live GPS + Medical ID."}
            </p>
          </div>
        </div>
        {mode === "modal" && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emergency modal"
            className="comic-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-zinc-900"
          >
            <X className="h-4 w-4" strokeWidth={2.2} />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((svc) => (
          <a
            key={svc.name}
            href={svc.href}
            target={svc.external ? "_blank" : undefined}
            rel={svc.external ? "noopener noreferrer" : undefined}
            className={`comic-card-sm flex items-center justify-between gap-3 p-3 transition-transform hover:-translate-y-0.5 ${svc.bg}`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-extrabold text-zinc-900">
                  {lang === "hi" ? svc.nameHi : svc.name}
                </p>
                <span className="rounded-md border border-zinc-900 bg-white px-1.5 py-0.5 text-[9px] font-extrabold text-zinc-900">
                  {svc.badge}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-700">
                {lang === "hi" ? svc.subHi : svc.sub}
              </p>
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-900">
              {svc.external ? (
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.2} />
              ) : (
                <PhoneCall className="h-3.5 w-3.5" strokeWidth={2.2} />
              )}
            </span>
          </a>
        ))}
      </div>

      {/* Share Live GPS + Medical ID Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-zinc-900 bg-[#FAF9F7] p-3 text-xs">
        <div className="flex items-center gap-2 text-zinc-700">
          <Siren className="h-4 w-4 shrink-0 text-rose-600" />
          <span>
            {lang === "hi"
              ? "अपनी लाइव लोकेशन, ब्लड ग्रुप और एलर्जी कार्ड परिवार को भेजें:"
              : "Send live GPS pin + Blood Group, Allergies & Emergency ID to family:"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="comic-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-emerald-300 px-3 py-1 text-xs font-bold text-zinc-900"
          >
            <Share2 className="h-3.5 w-3.5" />
            WhatsApp SOS
          </a>
          <motion.button
            type="button"
            whileTap={SQUASH_TAP}
            transition={SPRING_CRISP}
            onClick={handleCopySos}
            className="comic-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-white px-3 py-1 text-xs font-bold text-zinc-900"
          >
            {copiedSos ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                {lang === "hi" ? "कॉपी हुआ" : "Copied"}
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                {lang === "hi" ? "SOS विवरण कॉपी करें" : "Copy SOS Info"}
              </>
            )}
          </motion.button>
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
        className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4"
      >
        <motion.div
          onClick={(e) => e.stopPropagation()}
          style={{ transformOrigin: getModalTransformOrigin(origin) }}
          initial={{ opacity: 0, scale: 0.9, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 8 }}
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
