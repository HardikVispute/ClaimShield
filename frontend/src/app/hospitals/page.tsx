"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Bone,
  Brain,
  Clock,
  Eye,
  HeartHandshake,
  HeartPulse,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Search,
  Sparkles,
  Stethoscope,
  Thermometer,
  Wind,
} from "lucide-react";
import { EmergencyAmbulancePanel } from "@/components/EmergencyAmbulancePanel";
import { API_BASE, useApp } from "@/context/AppContext";
import { schemeLabel, UI_COPY } from "@/lib/i18n";
import {
  EASE_ORGANIC,
  SPRING_CRISP,
  SPRING_TACTILE,
  SQUASH_TAP,
} from "@/lib/motion";
import type {
  DoctorIntakeResponse,
  HospitalRecommendResponse,
  SchemeType,
} from "@/types/audit";

const RealHospitalMap = dynamic(
  () => import("@/components/RealHospitalMap").then((m) => m.RealHospitalMap),
  {
    ssr: false,
    loading: () => (
      <div className="comic-card flex h-[430px] items-center justify-center bg-white text-xs font-medium text-zinc-500">
        Loading real street map...
      </div>
    ),
  }
);

const QUICK_CITIES = [
  "Nashik",
  "Indore",
  "Pune",
  "Mumbai",
  "Bhopal",
  "Delhi",
  "Bengaluru",
  "Jaipur",
];

const BODY_AREAS = [
  { id: "chest", en: "Chest & Heart", hi: "सीना और हृदय", icon: HeartPulse, bg: "bg-rose-100" },
  { id: "head", en: "Head & Migraine", hi: "सिरदर्द / चक्कर", icon: Brain, bg: "bg-violet-100" },
  { id: "stomach", en: "Stomach & Digestion", hi: "पेट और पाचन", icon: Activity, bg: "bg-amber-100" },
  { id: "bones", en: "Bones, Back & Joints", hi: "हड्डी, कमर व जोड़", icon: Bone, bg: "bg-orange-100" },
  { id: "fever", en: "Fever & Infection", hi: "बुखार और संक्रमण", icon: Thermometer, bg: "bg-red-100" },
  { id: "breathing", en: "Breathing & Lungs", hi: "सांस और फेफड़े", icon: Wind, bg: "bg-sky-100" },
  { id: "skin", en: "Skin & Allergy", hi: "त्वचा और एलर्जी", icon: Sparkles, bg: "bg-pink-100" },
  { id: "ent", en: "Eyes, Ear & Throat", hi: "आंख, कान व गला", icon: Eye, bg: "bg-teal-100" },
  { id: "womens", en: "Women's Health", hi: "महिला स्वास्थ्य", icon: HeartHandshake, bg: "bg-fuchsia-100" },
  { id: "general", en: "General Checkup", hi: "सामान्य जांच", icon: Stethoscope, bg: "bg-emerald-100" },
] as const;

const DURATIONS = [
  { id: "Just started", en: "Just started", hi: "अभी शुरू हुआ" },
  { id: "1-3 days", en: "1–3 days", hi: "1–3 दिन" },
  { id: "1+ week", en: "1+ week", hi: "1+ सप्ताह" },
  { id: "Long-term", en: "Long-term", hi: "लंबे समय से" },
] as const;

export default function HospitalsFinderPage() {
  const { user, token, lang, scheme: defaultScheme } = useApp();
  const t = UI_COPY[lang];

  const [city, setCity] = useState("Nashik");
  const [cityInput, setCityInput] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<
    "idle" | "asking" | "granted" | "denied" | "unsupported"
  >("idle");

  // Doctor-style 2-step intake state
  const [intakeStep, setIntakeStep] = useState<"complaint" | "followup">("complaint");
  const [bodyAreas, setBodyAreas] = useState<string[]>(["general"]);
  const [symptomsText, setSymptomsText] = useState("");
  const [doctorIntake, setDoctorIntake] = useState<DoctorIntakeResponse | null>(null);
  const [doctorAnswers, setDoctorAnswers] = useState<Record<string, string>>({});
  const [loadingIntake, setLoadingIntake] = useState(false);

  const [painLevel, setPainLevel] = useState<number>(4);
  const [duration, setDuration] = useState<string>("1-3 days");
  const [selectedScheme, setSelectedScheme] = useState<SchemeType>(defaultScheme);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<HospitalRecommendResponse | null>(null);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<
    "all" | "pmjay" | "cghs" | "er" | "lowest"
  >("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedScheme(defaultScheme);
  }, [defaultScheme]);

  useEffect(() => {
    if (user?.medical_profile?.city) {
      setCity(user.medical_profile.city);
    }
  }, [user?.medical_profile?.city]);

  const fetchRecommendations = useCallback(
    async (override?: {
      lat?: number | null;
      lon?: number | null;
      cityName?: string;
    }) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (token) headers["X-Session-Token"] = token;

        const useLat = override && "lat" in override ? override.lat : coords?.lat;
        const useLon = override && "lon" in override ? override.lon : coords?.lon;
        const useCity = override?.cityName ?? city;

        const res = await fetch(`${API_BASE}/api/hospitals/recommend`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            latitude: useLat ?? null,
            longitude: useLon ?? null,
            city: useCity,
            symptoms_text: symptomsText,
            body_areas: bodyAreas,
            doctor_answers: doctorAnswers,
            pain_level: painLevel,
            duration,
            scheme: selectedScheme,
            lang,
          }),
        });
        if (!res.ok) {
          throw new Error("Could not load nearby hospitals right now.");
        }
        const data: HospitalRecommendResponse = await res.json();
        setResult(data);
        setSelectedHospitalId(data.hospitals[0]?.id ?? null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Request failed.");
      } finally {
        setLoading(false);
      }
    },
    [
      bodyAreas,
      city,
      coords?.lat,
      coords?.lon,
      doctorAnswers,
      duration,
      lang,
      painLevel,
      selectedScheme,
      symptomsText,
      token,
    ]
  );

  // Initial load for Nashik / user's saved city
  useEffect(() => {
    fetchRecommendations({ cityName: user?.medical_profile?.city || "Nashik" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requestLiveLocation = () => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setGeoStatus("unsupported");
      return;
    }
    setGeoStatus("asking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCoords({ lat, lon });
        setGeoStatus("granted");
        fetchRecommendations({ lat, lon });
      },
      () => {
        setGeoStatus("denied");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleCitySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cityInput.trim();
    if (!cleaned) return;
    setCoords(null);
    setGeoStatus("idle");
    setCity(cleaned);
    fetchRecommendations({ lat: null, lon: null, cityName: cleaned });
  };

  const toggleBodyArea = (id: string) => {
    setBodyAreas((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  const startDoctorQuestions = async () => {
    setLoadingIntake(true);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["X-Session-Token"] = token;

      const res = await fetch(`${API_BASE}/api/hospitals/intake-questions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          body_areas: bodyAreas,
          chief_complaint: symptomsText,
          lang,
        }),
      });
      if (!res.ok) {
        throw new Error("Could not load checkup questions.");
      }
      const data: DoctorIntakeResponse = await res.json();
      setDoctorIntake(data);
      setDoctorAnswers({});
      setIntakeStep("followup");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load questions.");
    } finally {
      setLoadingIntake(false);
    }
  };

  const filteredHospitals = useMemo(() => {
    if (!result) return [];
    let list = [...result.hospitals];
    if (filterMode === "pmjay") list = list.filter((h) => h.pmjay_empaneled);
    else if (filterMode === "cghs") list = list.filter((h) => h.cghs_empaneled);
    else if (filterMode === "er") list = list.filter((h) => h.emergency_24x7);
    else if (filterMode === "lowest") {
      const rank = {
        "Government / Teaching": 0,
        "Specialty Clinic": 1,
        "Multi-Speciality": 2,
        "Super-Speciality": 3,
      };
      list.sort((a, b) => rank[a.hospital_type] - rank[b.hospital_type]);
    }
    return list;
  }, [filterMode, result]);

  useEffect(() => {
    if (
      filteredHospitals.length > 0 &&
      !filteredHospitals.some((h) => h.id === selectedHospitalId)
    ) {
      setSelectedHospitalId(filteredHospitals[0].id);
    }
  }, [filteredHospitals, selectedHospitalId]);

  const painBadge =
    painLevel >= 8
      ? { label: lang === "hi" ? "तेज़ / गंभीर" : "Severe", color: "bg-rose-200 text-zinc-900" }
      : painLevel >= 5
        ? { label: lang === "hi" ? "मध्यम दर्द" : "Moderate", color: "bg-amber-200 text-zinc-900" }
        : { label: lang === "hi" ? "हल्का दर्द" : "Mild", color: "bg-emerald-200 text-zinc-900" };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 md:space-y-7">
      {/* Minimalist Cartoonic Header Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: EASE_ORGANIC }}
        className="comic-surface p-4 sm:p-6 md:p-8"
      >
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <span className="comic-pill inline-flex items-center gap-1.5 bg-amber-100 px-3 py-1 text-xs font-bold text-zinc-900">
              <Stethoscope className="h-3.5 w-3.5" strokeWidth={2.2} />
              {lang === "hi"
                ? "डॉक्टर जैसा जांच प्रवाह · लाइव अस्पताल मानचित्र"
                : "Doctor Checkup Flow · Real Nearby Hospitals & Directions"}
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {lang === "hi"
                ? "अपने पास सही अस्पताल खोजें"
                : "Find the right hospital near you"}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              {lang === "hi"
                ? "कहाँ दर्द है बताएं, सही डॉक्टर जानें और असली नजदीकी अस्पताल, अनुमानित खर्च व रास्ता देखें।"
                : "Share where it hurts to see the right doctor, real nearby hospitals, approx cost, and directions."}
            </p>
          </div>

          <div className="comic-card-sm shrink-0 bg-[#FAF9F7] p-4 lg:w-72">
            {user ? (
              <div>
                <p className="text-xs font-bold text-zinc-900">
                  {lang === "hi" ? "मेडिकल प्रोफ़ाइल जुड़ी है" : "Medical ID linked"}
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  {user.medical_profile.allergies.length > 0 ||
                  user.medical_profile.chronic_conditions.length > 0
                    ? `${user.medical_profile.chronic_conditions.length} ${
                        lang === "hi" ? "स्थितियाँ" : "conditions"
                      } · ${user.medical_profile.allergies.length} ${
                        lang === "hi" ? "एलर्जी दर्ज" : "allergies saved"
                      }`
                    : lang === "hi"
                      ? "एलर्जी और पुरानी बीमारियाँ जोड़ें ताकि डॉक्टर को सटीक नोट मिले।"
                      : "Add allergies or conditions to tailor triage questions."}
                </p>
                <Link
                  href="/profile"
                  className="mt-2 inline-block text-xs font-bold text-zinc-900 underline underline-offset-4"
                >
                  {lang === "hi" ? "मेडिकल कार्ड खोलें →" : "Update Medical ID →"}
                </Link>
              </div>
            ) : (
              <div>
                <p className="text-xs font-bold text-zinc-900">
                  {lang === "hi" ? "अपनी मेडिकल जानकारी सहेजें" : "Save your health profile"}
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  {lang === "hi"
                    ? "ब्लड ग्रुप, एलर्जी और बीमा सीमा एक बार सहेजें।"
                    : "Save blood group, allergies, and policy caps for smarter matching."}
                </p>
                <Link
                  href="/profile"
                  className="mt-2 inline-block text-xs font-bold text-zinc-900 underline underline-offset-4"
                >
                  {lang === "hi" ? "मेडिकल वॉल्ट खोलें →" : "Open Medical Vault →"}
                </Link>
              </div>
            )}
          </div>
        </div>
      </motion.section>

      {/* Calm High-Visibility Emergency Shortcut Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-rose-50 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-zinc-900 sm:text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" strokeWidth={2.2} />
          <span>
            {lang === "hi"
              ? "सीने में तेज़ दर्द, सांस लेने में दिक्कत या भारी खून बह रहा है?"
              : "Severe chest pain, trouble breathing, or heavy bleeding?"}
          </span>
        </div>
        <a
          href="tel:108"
          className="comic-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
        >
          <Phone className="h-3.5 w-3.5" strokeWidth={2.3} />
          {lang === "hi" ? "अभी 108 कॉल करें" : "Call 108 Now"}
        </a>
      </div>

      {/* Location + Doctor Checkup Intake Card */}
      <section className="comic-surface p-4 sm:p-6 md:p-7">
        {/* Location Bar: Live GPS + Free-Text Any-City Search + Quick Chips */}
        <div className="space-y-3 border-b-2 border-zinc-900/15 pb-5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <motion.button
                type="button"
                whileTap={SQUASH_TAP}
                transition={SPRING_TACTILE}
                onClick={requestLiveLocation}
                className="comic-btn inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-sky-200 px-4 py-2 text-xs font-bold text-zinc-900"
              >
                <LocateFixed className="h-4 w-4" strokeWidth={2.2} />
                {geoStatus === "asking"
                  ? lang === "hi"
                    ? "लोकेशन पूछ रहे हैं..."
                    : "Detecting GPS..."
                  : lang === "hi"
                    ? "मेरी लाइव लोकेशन उपयोग करें"
                    : "Detect My Live Location"}
              </motion.button>

              <span className="text-xs font-semibold text-zinc-600">
                {geoStatus === "granted" && coords
                  ? `${result?.location_label || "GPS Active"} (${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)})`
                  : geoStatus === "denied"
                    ? lang === "hi"
                      ? "अनुमति अस्वीकृत — शहर का नाम खोजें"
                      : "Location denied — search your city"
                    : result?.location_label || city}
              </span>
            </div>

            {/* Search Any Indian City */}
            <form onSubmit={handleCitySearch} className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder={
                    lang === "hi"
                      ? "कोई भी शहर खोजें (नासिक, नागपुर...)"
                      : "Search any city (Nashik, Nagpur...)"
                  }
                  className="comic-input min-h-[40px] w-full pl-9 pr-3 text-xs text-zinc-900"
                />
              </div>
              <button
                type="submit"
                className="comic-btn min-h-[40px] rounded-xl bg-amber-200 px-4 text-xs font-bold text-zinc-900"
              >
                {lang === "hi" ? "खोजें" : "Search"}
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_CITIES.map((c) => {
              const active = !coords && city.toLowerCase() === c.toLowerCase();
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCoords(null);
                    setGeoStatus("idle");
                    setCity(c);
                    setCityInput("");
                    fetchRecommendations({ lat: null, lon: null, cityName: c });
                  }}
                  className={`min-h-[30px] rounded-full border-2 border-zinc-900 px-3 py-0.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-amber-200 text-zinc-900 shadow-[2px_2px_0px_#18181b]"
                      : "bg-[#FAF9F7] text-zinc-700 hover:bg-amber-100"
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-Step Doctor Clinical Intake */}
        <AnimatePresence mode="wait">
          {intakeStep === "complaint" ? (
            <motion.div
              key="step-complaint"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_ORGANIC }}
              className="mt-5 space-y-5"
            >
              <div>
                <h2 className="text-base font-bold text-zinc-900">
                  {lang === "hi"
                    ? "आज आपको कहाँ तकलीफ हो रही है?"
                    : "Where are you feeling pain or unwell today?"}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-600">
                  {lang === "hi"
                    ? "नीचे समस्या चुनें और अपने शब्दों में बताएं — इसके बाद हम डॉक्टर की तरह 2–3 छोटे सवाल पूछेंगे।"
                    : "Select the affected area(s) and briefly share what's bothering you — next, we'll ask 2–3 focused doctor follow-up questions."}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                  {BODY_AREAS.map((area) => {
                    const Icon = area.icon;
                    const active = bodyAreas.includes(area.id);
                    return (
                      <motion.button
                        key={area.id}
                        type="button"
                        whileTap={SQUASH_TAP}
                        transition={SPRING_CRISP}
                        onClick={() => toggleBodyArea(area.id)}
                        className={`flex min-h-[60px] items-center gap-2.5 rounded-xl border-2 border-zinc-900 p-2.5 text-left transition-colors ${
                          active
                            ? `${area.bg} shadow-[3px_3px_0px_#18181b]`
                            : "bg-[#FAF9F7] hover:bg-white"
                        }`}
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-900">
                          <Icon className="h-4 w-4" strokeWidth={2} />
                        </span>
                        <span className="text-xs font-bold leading-tight text-zinc-900">
                          {lang === "hi" ? area.hi : area.en}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="symptoms-textarea"
                  className="block text-xs font-bold text-zinc-900"
                >
                  {lang === "hi"
                    ? "अपनी तकलीफ विस्तार से लिखें (वैकल्पिक)"
                    : "Tell the doctor what hurts or what symptoms you noticed (optional)"}
                </label>
                <textarea
                  id="symptoms-textarea"
                  rows={3}
                  value={symptomsText}
                  onChange={(e) => setSymptomsText(e.target.value)}
                  placeholder={
                    lang === "hi"
                      ? "उदाहरण: कल शाम से दाहिने पेट के निचले हिस्से में दर्द है और हल्का बुखार भी महसूस हो रहा है..."
                      : "Example: Sharp pain in my chest when walking, or high fever since yesterday evening..."
                  }
                  className="comic-input mt-2 w-full p-3 text-sm text-zinc-900 placeholder:text-zinc-400"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => fetchRecommendations()}
                  className="min-h-[40px] rounded-xl px-2 text-xs font-bold text-zinc-600 underline underline-offset-4 hover:text-zinc-900"
                >
                  {lang === "hi"
                    ? "सीधे नजदीकी अस्पताल दिखाएं"
                    : "Skip questions & show nearby hospitals"}
                </button>

                <motion.button
                  type="button"
                  disabled={loadingIntake}
                  whileTap={SQUASH_TAP}
                  transition={SPRING_TACTILE}
                  onClick={startDoctorQuestions}
                  className="comic-btn min-h-[46px] rounded-xl bg-emerald-300 px-6 py-2.5 text-sm font-bold text-zinc-900"
                >
                  {loadingIntake
                    ? lang === "hi"
                      ? "सवाल तैयार हो रहे हैं..."
                      : "Preparing doctor questions..."
                    : lang === "hi"
                      ? "आगे बढ़ें: डॉक्टर के सवालों के जवाब दें →"
                      : "Continue to Doctor's Questions →"}
                </motion.button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="step-followup"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_ORGANIC }}
              className="mt-5 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-zinc-900 bg-[#FAF9F7] p-4">
                <div>
                  <p className="text-xs font-bold text-zinc-900">
                    {doctorIntake?.greeting}
                  </p>
                  {doctorIntake?.profile_note && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-700">
                      {doctorIntake.profile_note}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIntakeStep("complaint")}
                  className="text-xs font-bold text-zinc-600 underline underline-offset-4 hover:text-zinc-900"
                >
                  {lang === "hi" ? "← लक्षण बदलें" : "← Change symptoms"}
                </button>
              </div>

              {/* Doctor OPQRST Follow-up Question Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {doctorIntake?.questions.map((q) => (
                  <div
                    key={q.id}
                    className="comic-card-sm flex flex-col justify-between bg-[#FAF9F7] p-4"
                  >
                    <p className="text-xs font-bold leading-snug text-zinc-900">
                      {q.question}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {q.options.map((opt) => {
                        const selected = doctorAnswers[q.id] === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setDoctorAnswers((prev) => ({
                                ...prev,
                                [q.id]: opt,
                              }))
                            }
                            className={`rounded-lg border-2 border-zinc-900 px-2.5 py-1.5 text-left text-[11px] font-bold transition-colors ${
                              selected
                                ? "bg-amber-200 text-zinc-900 shadow-[2px_2px_0px_#18181b]"
                                : "bg-white text-zinc-700 hover:bg-amber-50"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pain Level, Duration & Coverage */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="comic-card-sm bg-[#FAF9F7] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="pain-slider"
                      className="text-xs font-bold text-zinc-900"
                    >
                      {lang === "hi" ? "दर्द का स्तर" : "Pain intensity"}
                    </label>
                    <span
                      className={`rounded-full border-2 border-zinc-900 px-2.5 py-0.5 text-[11px] font-bold ${painBadge.color}`}
                    >
                      {painLevel}/10 · {painBadge.label}
                    </span>
                  </div>
                  <input
                    id="pain-slider"
                    type="range"
                    min={1}
                    max={10}
                    value={painLevel}
                    onChange={(e) => setPainLevel(Number(e.target.value))}
                    className="mt-3 w-full cursor-pointer accent-zinc-900"
                  />
                </div>

                <div className="comic-card-sm bg-[#FAF9F7] p-4">
                  <p className="text-xs font-bold text-zinc-900">
                    {lang === "hi" ? "यह कब से है?" : "Duration"}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {DURATIONS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDuration(d.id)}
                        className={`rounded-lg border-2 border-zinc-900 px-2 py-1 text-[11px] font-bold ${
                          duration === d.id
                            ? "bg-amber-200 text-zinc-900"
                            : "bg-white text-zinc-700"
                        }`}
                      >
                        {lang === "hi" ? d.hi : d.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="comic-card-sm flex flex-col justify-between bg-[#FAF9F7] p-4">
                  <label className="block text-xs font-bold text-zinc-900">
                    {t.coverage}
                    <select
                      value={selectedScheme}
                      onChange={(e) =>
                        setSelectedScheme(e.target.value as SchemeType)
                      }
                      className="comic-input mt-2 min-h-[38px] w-full px-3 py-1.5 text-xs font-bold text-zinc-900"
                    >
                      <option value="PRIVATE_INSURANCE">{t.schemePrivate}</option>
                      <option value="PM_JAY">{t.schemePmjay}</option>
                      <option value="CGHS">{t.schemeCghs}</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex justify-end">
                <motion.button
                  type="button"
                  disabled={loading}
                  whileTap={SQUASH_TAP}
                  transition={SPRING_TACTILE}
                  onClick={() => fetchRecommendations()}
                  className="comic-btn min-h-[46px] w-full rounded-xl bg-emerald-300 px-7 py-2.5 text-sm font-bold text-zinc-900 sm:w-auto"
                >
                  {loading
                    ? lang === "hi"
                      ? "नजदीकी अस्पताल और खर्च खोज रहे हैं..."
                      : "Matching real nearby hospitals..."
                    : lang === "hi"
                      ? "डॉक्टर सलाह और नजदीकी अस्पताल देखें"
                      : "Get Doctor's Guidance & Nearby Hospitals"}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {errorMsg && (
          <p className="mt-4 rounded-xl border-2 border-zinc-900 bg-rose-100 px-4 py-2.5 text-xs font-bold text-rose-900">
            {errorMsg}
          </p>
        )}
      </section>

      {/* Guidance Summary */}
      {result && (
        <>
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: EASE_ORGANIC }}
            className={`comic-surface p-4 sm:p-6 ${
              result.urgency === "urgent"
                ? "bg-rose-50"
                : result.urgency === "soon"
                  ? "bg-amber-50"
                  : "bg-emerald-50"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="comic-pill inline-flex items-center gap-1.5 bg-white px-3.5 py-1 text-xs font-extrabold text-zinc-900">
                  {result.urgency === "urgent" && (
                    <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                  )}
                  {result.urgency === "urgent"
                    ? lang === "hi"
                      ? "तुरंत इमरजेंसी में जाएं"
                      : "Go to Emergency Now"
                    : result.urgency === "soon"
                      ? lang === "hi"
                        ? "1–2 दिन में डॉक्टर को दिखाएं"
                        : "See a Doctor in 1–2 Days"
                      : lang === "hi"
                        ? "सामान्य डॉक्टर जांच काफी है"
                        : "Normal Clinic Visit"}
                </span>
                <h2 className="mt-2.5 text-xl font-black tracking-tight text-zinc-900 sm:text-2xl">
                  {lang === "hi" ? "सबसे सही डॉक्टर: " : "Best doctor for you: "}
                  <span className="underline decoration-amber-300 decoration-4 underline-offset-4">
                    {lang === "hi"
                      ? result.recommended_department_hi
                      : result.recommended_department}
                  </span>
                </h2>
              </div>
              <span className="rounded-full border-2 border-zinc-900 bg-white px-3 py-1 text-xs font-bold text-zinc-800">
                {result.location_label}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-zinc-900 sm:text-base">
              {lang === "hi" ? result.triage_summary_hi : result.triage_summary}
            </p>

            {/* Immediate Crisis Action Bar for Urgent Cases */}
            {(result.urgency === "urgent" || painLevel >= 8) && (() => {
              const erCandidates = result.hospitals.filter((h) => h.emergency_24x7);
              const nearestEr = (erCandidates.length > 0 ? erCandidates : result.hospitals)
                .slice()
                .sort((a, b) => a.distance_km - b.distance_km)[0];
              const nearestErUrl = nearestEr
                ? `https://www.google.com/maps/dir/?api=1&origin=${result.center_lat},${result.center_lon}&destination=${nearestEr.latitude},${nearestEr.longitude}&travelmode=driving`
                : null;
              return (
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <a
                    href="tel:108"
                    className="comic-btn inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700 sm:flex-initial"
                  >
                    <Phone className="h-4 w-4 shrink-0" strokeWidth={2.3} />
                    {lang === "hi" ? "अभी 108 एम्बुलेंस बुलाएं" : "Call 108 Ambulance Now"}
                  </a>
                  {nearestEr && nearestErUrl && (
                    <a
                      href={nearestErUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="comic-btn inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 sm:flex-initial"
                    >
                      <Navigation className="h-4 w-4 shrink-0" strokeWidth={2.2} />
                      <span className="truncate">
                        {lang === "hi"
                          ? `नज़दीकी इमरजेंसी: ${nearestEr.name} (${nearestEr.distance_km} km)`
                          : `Nearest ER: ${nearestEr.name} (${nearestEr.distance_km} km)`}
                      </span>
                    </a>
                  )}
                </div>
              );
            })()}

            {result.profile_notes.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {result.profile_notes.map((note, idx) => (
                  <span
                    key={idx}
                    className="rounded-xl border-2 border-zinc-900 bg-white px-3 py-1 text-xs font-semibold text-zinc-900"
                  >
                    {note}
                  </span>
                ))}
              </div>
            )}

            {result.questions_for_doctor.length > 0 && (
              <div className="mt-4 rounded-xl border-2 border-zinc-900 bg-white p-4">
                <p className="text-xs font-bold text-zinc-900">
                  {lang === "hi"
                    ? "अस्पताल में डॉक्टर से पूछने के लिए सवाल:"
                    : "Important questions to ask your doctor:"}
                </p>
                <ul className="mt-2 grid grid-cols-1 gap-2 text-xs text-zinc-700 md:grid-cols-3">
                  {result.questions_for_doctor.map((q, i) => (
                    <li
                      key={i}
                      className="rounded-lg border border-zinc-200 bg-[#FAF9F7] px-3 py-2"
                    >
                      • {q}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </motion.section>

          {/* Show Emergency Ambulance prominently on urgent cases */}
          {(result.urgency === "urgent" || painLevel >= 7) && (
            <EmergencyAmbulancePanel
              mode="inline"
              coords={coords}
              locationLabel={result.location_label}
            />
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 sm:px-0">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", lang === "hi" ? "सभी अस्पताल" : "All Hospitals"],
                  ["pmjay", lang === "hi" ? "आयुष्मान कैशलेस" : "PM-JAY Cashless"],
                  ["cghs", "CGHS"],
                  ["er", lang === "hi" ? "24x7 इमरजेंसी" : "24x7 Emergency"],
                  ["lowest", lang === "hi" ? "सबसे कम खर्च" : "Lowest Cost"],
                ] as const
              ).map(([key, label]) => {
                const active = filterMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterMode(key)}
                    className={`min-h-[34px] rounded-full border-2 border-zinc-900 px-3.5 py-1 text-xs font-bold transition-colors ${
                      active
                        ? "bg-amber-200 text-zinc-900 shadow-[2px_2px_0px_#18181b]"
                        : "bg-white text-zinc-700 hover:bg-amber-50"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-bold text-zinc-700">
              {filteredHospitals.length}{" "}
              {lang === "hi" ? "अस्पताल मिले" : "hospitals"} ·{" "}
              {schemeLabel(selectedScheme, lang)}
            </span>
          </div>

          {/* Real Interactive Street Map + Hospital Cards */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <RealHospitalMap
                centerLat={result.center_lat}
                centerLon={result.center_lon}
                locationLabel={result.location_label}
                source={result.source}
                hospitals={filteredHospitals}
                selectedId={selectedHospitalId}
                onSelect={setSelectedHospitalId}
                lang={lang}
              />
            </div>

            <div className="clean-scroll space-y-3.5 px-3 sm:px-0 lg:col-span-5 lg:max-h-[590px] lg:overflow-y-auto lg:pr-1">
              {filteredHospitals.length === 0 ? (
                <div className="comic-card p-6 text-center text-sm font-bold text-zinc-700">
                  {lang === "hi"
                    ? "इस फ़िल्टर में कोई अस्पताल नहीं मिला।"
                    : "No hospitals matched this filter."}
                </div>
              ) : (
                filteredHospitals.map((h) => {
                  const selected = selectedHospitalId === h.id;
                  const dirUrl = `https://www.google.com/maps/dir/?api=1&origin=${result.center_lat},${result.center_lon}&destination=${h.latitude},${h.longitude}&travelmode=driving`;
                  const hasDialPhone = /\d{4,}/.test(h.phone);
                  return (
                    <div
                      key={h.id}
                      onClick={() => setSelectedHospitalId(h.id)}
                      className={`comic-card-sm cursor-pointer p-4 transition-colors ${
                        selected ? "bg-amber-50" : "bg-white hover:bg-[#FAF9F7]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              style={{ backgroundColor: h.theme_color }}
                              className="h-3 w-3 shrink-0 rounded-full border-2 border-zinc-900"
                            />
                            <h3 className="text-sm font-bold text-zinc-900">
                              {h.name}
                            </h3>
                          </div>
                          <p className="mt-0.5 text-xs text-zinc-600">
                            {h.area}, {h.city} · {h.hospital_type}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg border-2 border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-bold text-zinc-900">
                          ★ {h.rating.toFixed(1)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-900 bg-sky-100 px-2.5 py-0.5 text-zinc-900">
                          <MapPin className="h-3 w-3" /> {h.distance_km} km
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-zinc-900 bg-white px-2.5 py-0.5 text-zinc-900">
                          <Clock className="h-3 w-3" /> ~{h.eta_minutes} min
                        </span>
                        {h.pmjay_empaneled && (
                          <span className="rounded-full border border-zinc-900 bg-emerald-200 px-2.5 py-0.5 text-zinc-900">
                            PM-JAY
                          </span>
                        )}
                        {h.cghs_empaneled && (
                          <span className="rounded-full border border-zinc-900 bg-violet-200 px-2.5 py-0.5 text-zinc-900">
                            CGHS
                          </span>
                        )}
                        {h.emergency_24x7 && (
                          <span className="rounded-full border border-zinc-900 bg-rose-200 px-2.5 py-0.5 text-zinc-900">
                            24x7 ER
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-xs font-medium text-zinc-800">
                        {lang === "hi" ? h.why_recommended_hi : h.why_recommended}
                      </p>

                      {/* Approx Cost Box (Big, Plain Numbers) */}
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-3 text-xs">
                        <div>
                          <p className="text-[11px] font-semibold text-zinc-500">
                            {lang === "hi" ? "डॉक्टर की फीस" : "Doctor visit"}
                          </p>
                          <p className="mt-0.5 text-base font-extrabold text-zinc-900 tabular-nums sm:text-lg">
                            {h.costs.opd_fee}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-zinc-500">
                            {lang === "hi" ? "शुरुआती जांच" : "Basic tests"}
                          </p>
                          <p className="mt-0.5 text-base font-extrabold text-zinc-900 tabular-nums sm:text-lg">
                            {h.costs.diagnostics_range}
                          </p>
                        </div>
                        <div className="col-span-2 rounded-xl border-2 border-zinc-900 bg-emerald-100 p-2.5">
                          <p className="text-[11px] font-bold text-emerald-950">
                            {selectedScheme === "PM_JAY"
                              ? lang === "hi"
                                ? "आयुष्मान कार्ड के साथ अनुमानित खर्च"
                                : "Expected total with Ayushman Bharat"
                              : selectedScheme === "CGHS"
                                ? lang === "hi"
                                  ? "CGHS के साथ अनुमानित खर्च"
                                  : "Expected total with CGHS"
                                : lang === "hi"
                                  ? "आपकी योजना के साथ अनुमानित खर्च"
                                  : "Expected total with your plan"}
                          </p>
                          <p className="mt-0.5 text-lg font-black text-emerald-900 tabular-nums sm:text-xl">
                            {selectedScheme === "PM_JAY"
                              ? h.costs.pmjay_estimate
                              : selectedScheme === "CGHS"
                                ? h.costs.cghs_estimate
                                : h.costs.private_estimate}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        {hasDialPhone ? (
                          <a
                            href={`tel:${h.phone.replace(/[^+\d]/g, "")}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-bold text-zinc-800 hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" /> {h.phone}
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-zinc-600">
                            <Phone className="h-3.5 w-3.5" /> {h.phone}
                          </span>
                        )}

                        <a
                          href={dirUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="comic-btn inline-flex items-center gap-1 rounded-xl bg-amber-200 px-3 py-1 text-xs font-bold text-zinc-900"
                        >
                          <Navigation className="h-3 w-3" />
                          {lang === "hi" ? "Google Maps रास्ता" : "Directions"}
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Always-available Emergency Ambulance Hub below results for non-urgent searches */}
          {result.urgency !== "urgent" && painLevel < 7 && (
            <EmergencyAmbulancePanel
              mode="inline"
              coords={coords}
              locationLabel={result.location_label}
            />
          )}
        </>
      )}
    </div>
  );
}
