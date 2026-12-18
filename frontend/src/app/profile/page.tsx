"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Check,
  Download,
  FolderHeart,
  HeartPulse,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  X,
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
import type { MedicalProfile, SchemeType, UserProfile } from "@/types/audit";

const COMMON_CONDITIONS = [
  "Diabetes",
  "Hypertension (BP)",
  "Asthma",
  "Heart Condition",
  "Thyroid",
  "Kidney Care",
  "Arthritis",
  "Migraine",
];

const FAMILY_HISTORY_OPTIONS = [
  "Heart Disease",
  "Diabetes",
  "High Blood Pressure",
  "Stroke",
  "Cancer",
  "Asthma / Allergy",
  "Kidney Disease",
];

const VACCINE_OPTIONS = [
  "COVID-19 (Full)",
  "Tetanus (Td)",
  "Hepatitis B",
  "Annual Flu Shot",
  "Pneumococcal",
  "Typhoid",
];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];

export default function MedicalProfilePage() {
  const {
    user,
    token,
    isBooting,
    lang,
    openAuthModal,
    handleProfileUpdated,
    handleLogout,
  } = useApp();
  const t = UI_COPY[lang];

  const [name, setName] = useState("");
  const [insurerName, setInsurerName] = useState("");
  const [defaultScheme, setDefaultScheme] =
    useState<SchemeType>("PRIVATE_INSURANCE");
  const [defaultRoomLimit, setDefaultRoomLimit] = useState<number>(5000);
  const [preferredLang, setPreferredLang] = useState<"en" | "hi">("en");

  const [dob, setDob] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [bloodPressure, setBloodPressure] = useState("");
  const [bloodSugar, setBloodSugar] = useState("");
  const [smokingStatus, setSmokingStatus] = useState("");
  const [alcoholUse, setAlcoholUse] = useState("");
  const [organDonor, setOrganDonor] = useState(false);

  const [conditions, setConditions] = useState<string[]>([]);
  const [customCondition, setCustomCondition] = useState("");
  const [familyHistory, setFamilyHistory] = useState<string[]>([]);
  const [vaccinations, setVaccinations] = useState<string[]>([]);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [newAllergy, setNewAllergy] = useState("");
  const [medications, setMedications] = useState<string[]>([]);
  const [newMedication, setNewMedication] = useState("");
  const [pastSurgeries, setPastSurgeries] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");

  const [primaryDoctorName, setPrimaryDoctorName] = useState("");
  const [primaryDoctorPhone, setPrimaryDoctorPhone] = useState("");
  const [preferredHospital, setPreferredHospital] = useState("");

  const [tpaName, setTpaName] = useState("");
  const [policyNumber, setPolicyNumber] = useState("");
  const [policyRenewalDate, setPolicyRenewalDate] = useState("");
  const [sumInsured, setSumInsured] = useState("");
  const [nomineeName, setNomineeName] = useState("");
  const [abhaId, setAbhaId] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");

  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const med = user.medical_profile || ({} as MedicalProfile);
    setName(user.name || "");
    setInsurerName(user.insurer_name || "");
    setDefaultScheme(user.default_scheme || "PRIVATE_INSURANCE");
    setDefaultRoomLimit(user.default_room_limit || 5000);
    setPreferredLang(user.preferred_lang || "en");

    setDob(med.date_of_birth || "");
    setAge(med.age != null ? String(med.age) : "");
    setGender(med.gender || "");
    setPhone(med.phone || "");
    setAddress(med.address || "");
    setCity(med.city || "");
    setBloodGroup(med.blood_group || "");
    setHeightCm(med.height_cm != null ? String(med.height_cm) : "");
    setWeightKg(med.weight_kg != null ? String(med.weight_kg) : "");
    setBloodPressure(med.blood_pressure || "");
    setBloodSugar(med.blood_sugar_fasting || "");
    setSmokingStatus(med.smoking_status || "");
    setAlcoholUse(med.alcohol_use || "");
    setOrganDonor(Boolean(med.organ_donor));

    setConditions(med.chronic_conditions || []);
    setFamilyHistory(med.family_history || []);
    setVaccinations(med.vaccination_records || []);
    setAllergies(med.allergies || []);
    setMedications(med.current_medications || []);
    setPastSurgeries(med.past_surgeries || "");
    setMedicalNotes(med.medical_notes || "");

    setPrimaryDoctorName(med.primary_doctor_name || "");
    setPrimaryDoctorPhone(med.primary_doctor_phone || "");
    setPreferredHospital(med.preferred_hospital || "");

    setTpaName(med.tpa_name || "");
    setPolicyNumber(med.policy_number || "");
    setPolicyRenewalDate(med.policy_renewal_date || "");
    setSumInsured(med.sum_insured != null ? String(med.sum_insured) : "");
    setNomineeName(med.nominee_name || "");
    setAbhaId(med.abha_id || "");
    setEmergencyName(med.emergency_contact_name || "");
    setEmergencyPhone(med.emergency_contact_phone || "");
  }, [user]);

  const toggleItem = (
    item: string,
    list: string[],
    setter: (next: string[]) => void
  ) => {
    setter(
      list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
    );
  };

  const addTag = (
    val: string,
    list: string[],
    setter: (next: string[]) => void,
    clearInput: () => void
  ) => {
    const clean = val.trim();
    if (!clean) return;
    if (!list.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setter([...list, clean]);
    }
    clearInput();
  };

  const completeness = useMemo(() => {
    const checks = [
      Boolean(name.trim()),
      Boolean(age || dob),
      Boolean(gender),
      Boolean(bloodGroup),
      Boolean(heightCm && weightKg),
      Boolean(city.trim()),
      Boolean(phone.trim()),
      Boolean(bloodPressure.trim()),
      conditions.length > 0 || Boolean(medicalNotes.trim()),
      allergies.length > 0,
      medications.length > 0,
      Boolean(primaryDoctorName.trim()),
      Boolean(insurerName.trim() || policyNumber.trim()),
      Boolean(emergencyName.trim() && emergencyPhone.trim()),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [
    age,
    allergies.length,
    bloodGroup,
    bloodPressure,
    city,
    conditions.length,
    dob,
    emergencyName,
    emergencyPhone,
    gender,
    heightCm,
    insurerName,
    medicalNotes,
    medications.length,
    name,
    phone,
    policyNumber,
    primaryDoctorName,
    weightKg,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setErrorMsg(null);
    setSavedBanner(false);

    const medicalProfilePayload: MedicalProfile = {
      age: age ? Number(age) : null,
      date_of_birth: dob || null,
      gender: gender || null,
      phone: phone.trim() || null,
      address: address.trim() || null,
      blood_group: bloodGroup || null,
      height_cm: heightCm ? Number(heightCm) : null,
      weight_kg: weightKg ? Number(weightKg) : null,
      blood_pressure: bloodPressure.trim() || null,
      blood_sugar_fasting: bloodSugar.trim() || null,
      smoking_status: smokingStatus || null,
      alcohol_use: alcoholUse || null,
      organ_donor: organDonor,
      city: city.trim() || null,
      chronic_conditions: conditions,
      family_history: familyHistory,
      allergies,
      current_medications: medications,
      vaccination_records: vaccinations,
      past_surgeries: pastSurgeries.trim() || null,
      medical_notes: medicalNotes.trim() || null,
      primary_doctor_name: primaryDoctorName.trim() || null,
      primary_doctor_phone: primaryDoctorPhone.trim() || null,
      preferred_hospital: preferredHospital.trim() || null,
      emergency_contact_name: emergencyName.trim() || null,
      emergency_contact_phone: emergencyPhone.trim() || null,
      tpa_name: tpaName.trim() || null,
      policy_number: policyNumber.trim() || null,
      policy_renewal_date: policyRenewalDate || null,
      sum_insured: sumInsured ? Number(sumInsured) : null,
      nominee_name: nomineeName.trim() || null,
      abha_id: abhaId.trim() || null,
    };

    try {
      const res = await fetch(`${API_BASE}/api/profile`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Token": token,
        },
        body: JSON.stringify({
          name: name.trim(),
          insurer_name: insurerName.trim(),
          default_scheme: defaultScheme,
          default_room_limit: defaultRoomLimit,
          preferred_lang: preferredLang,
          medical_profile: medicalProfilePayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Could not save medical profile.");
      }
      handleProfileUpdated(data as UserProfile);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!token || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await downloadAuthenticatedFile(
        `${API_BASE}/api/profile/pdf`,
        `ClaimShield_Medical_ID_${(user?.name || "Patient").replace(/\s+/g, "_")}.pdf`,
        token
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "PDF download failed.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const bmiValue = (() => {
    const h = Number(heightCm);
    const w = Number(weightKg);
    if (!h || !w || h < 50) return null;
    return (w / Math.pow(h / 100, 2)).toFixed(1);
  })();

  if (isBooting) {
    return (
      <div className="mx-auto max-w-5xl pt-16 text-center text-xs text-zinc-400">
        {t.loading}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl space-y-8 pt-4">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_ORGANIC }}
          className="comic-card p-7 sm:p-10"
        >
          <span className="comic-pill inline-flex items-center gap-1.5 bg-rose-100 px-3 py-1 text-xs font-bold text-zinc-900">
            <HeartPulse className="h-3.5 w-3.5 text-rose-700" />
            {lang === "hi"
              ? "विस्तृत परिवार मेडिकल प्रोफ़ाइल वॉल्ट"
              : "Complete Personal Medical Profile Vault"}
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {lang === "hi"
              ? "अपनी पूरी मेडिकल, पारिवारिक और बीमा जानकारी एक बार सहेजें"
              : "Save your complete health, doctor & insurance record once"}
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-600">
            {lang === "hi"
              ? "ब्लड ग्रुप, ब्लड प्रेशर, शुगर, एलर्जी, पारिवारिक बीमारी इतिहास, टीकाकरण, पसंदीदा डॉक्टर, TPA/बीमा पॉलिसी और आपातकालीन संपर्क सब कुछ सुरक्षित रखें — और कभी भी आधिकारिक PDF डाउनलोड करें।"
              : "Store vitals (BP, fasting sugar, BMI), allergies, chronic conditions, family medical history, vaccinations, primary doctor, TPA/policy renewal, and emergency contacts — reusable across bill audits, Kavach AI, and hospital triage, with 1-click official PDF export."}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <motion.button
              type="button"
              whileTap={SQUASH_TAP}
              transition={SPRING_TACTILE}
              onPointerDown={setPointerOriginVars}
              onClick={(e) => openAuthModal(capturePointerOrigin(e))}
              className="comic-btn origin-surface min-h-[44px] rounded-xl bg-amber-200 px-6 py-2.5 text-sm font-bold text-zinc-900"
            >
              {lang === "hi"
                ? "साइन इन करें या नई प्रोफ़ाइल बनाएं"
                : "Sign in or Create Medical Profile"}
            </motion.button>
          </div>
        </motion.section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 md:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 px-3.5 sm:px-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
            {lang === "hi"
              ? "विस्तृत मेडिकल और बीमा प्रोफ़ाइल"
              : "Detailed Medical & Insurance Profile"}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {lang === "hi"
              ? "यह सारा डेटा आपके खाते में सहेजा रहता है और Kavach AI, बिल जांच व अस्पताल सुझावों में उपयोग होता है।"
              : "Every detail stays saved permanently for Kavach AI, hospital triage, bill auditing, and official PDF export."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="comic-btn min-h-[36px] rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-900"
        >
          {t.signOut}
        </button>
      </div>

      {/* Completeness & Quick Links */}
      <div className="comic-surface flex flex-wrap items-center justify-between gap-4 bg-[#FAF9F7] p-4">
        <div className="min-w-[200px] flex-1">
          <div className="flex items-center justify-between text-xs font-bold text-zinc-900">
            <span>
              {lang === "hi" ? "प्रोफ़ाइल पूर्णता" : "Medical profile completeness"}
            </span>
            <span className="tabular-nums">{completeness}%</span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border-2 border-zinc-900 bg-white">
            <div
              style={{ width: `${completeness}%` }}
              className="h-full bg-emerald-300 transition-[width] duration-300"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/bills"
            className="comic-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-zinc-900"
          >
            <FolderHeart className="h-3.5 w-3.5" />
            {lang === "hi" ? "बिल व डॉक्यूमेंट वॉल्ट" : "Open Vault"}
          </Link>
          <Link
            href="/ai"
            className="comic-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-200 px-3 py-1.5 text-xs font-bold text-zinc-900"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Kavach AI ({user.ai_credits})
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Sticky Emergency Medical ID Card */}
        <aside className="lg:sticky lg:top-20 lg:col-span-4">
          <div className="comic-surface p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3 border-b-2 border-zinc-900/10 pb-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                  {lang === "hi" ? "आपातकालीन मेडिकल कार्ड" : "Emergency Medical ID"}
                </p>
                <h2 className="mt-1 text-lg font-bold text-zinc-900">
                  {name || user.name}
                </h2>
                <p className="text-xs text-zinc-600">
                  {[age ? `${age} yrs` : null, gender || null, city || null]
                    .filter(Boolean)
                    .join(" · ") || user.email}
                </p>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-rose-100 text-sm font-extrabold text-zinc-900">
                {bloodGroup || "—"}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl border border-zinc-200 bg-[#FAF9F7] p-2">
                <p className="text-zinc-500">BMI</p>
                <p className="font-bold text-zinc-900 tabular-nums">{bmiValue || "—"}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-[#FAF9F7] p-2">
                <p className="text-zinc-500">BP</p>
                <p className="font-bold text-zinc-900 tabular-nums">{bloodPressure || "—"}</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-[#FAF9F7] p-2">
                <p className="text-zinc-500">Sugar</p>
                <p className="font-bold text-zinc-900 tabular-nums">{bloodSugar || "—"}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3">
                <p className="flex items-center gap-1.5 font-bold text-rose-900">
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                  {lang === "hi" ? "एलर्जी" : "Allergies"}
                </p>
                <p className="mt-1 font-medium text-rose-800">
                  {allergies.length > 0
                    ? allergies.join(", ")
                    : lang === "hi"
                      ? "कोई एलर्जी दर्ज नहीं"
                      : "None recorded"}
                </p>
              </div>

              <div>
                <p className="font-semibold text-zinc-500">
                  {lang === "hi" ? "बीमारियाँ व दवाएं" : "Conditions & Medications"}
                </p>
                <p className="mt-1 text-zinc-800">
                  {conditions.length > 0 ? conditions.join(", ") : "None listed"}
                </p>
                {medications.length > 0 && (
                  <p className="mt-1 text-[11px] text-zinc-600">
                    Meds: {medications.join(", ")}
                  </p>
                )}
              </div>

              <div className="border-t border-zinc-200 pt-3">
                <p className="font-semibold text-zinc-500">
                  {lang === "hi" ? "बीमा व आपातकालीन संपर्क" : "Coverage & Emergency"}
                </p>
                <p className="mt-1 font-bold text-zinc-900">
                  {schemeLabel(defaultScheme, lang)}
                  {insurerName ? ` · ${insurerName}` : ""}
                </p>
                {policyNumber && (
                  <p className="text-[11px] text-zinc-600">Policy: {policyNumber}</p>
                )}
                {abhaId && <p className="text-[11px] text-zinc-600">ABHA: {abhaId}</p>}
                {(emergencyName || emergencyPhone) && (
                  <p className="mt-1 text-[11px] font-bold text-zinc-800">
                    SOS: {[emergencyName, emergencyPhone].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            </div>

            <motion.button
              type="button"
              disabled={downloadingPdf}
              whileTap={SQUASH_TAP}
              transition={SPRING_CRISP}
              onClick={handleDownloadPdf}
              className="comic-btn mt-5 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-200 px-3 py-2 text-xs font-bold text-zinc-900 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={2} />
              {downloadingPdf ? t.generatingPdf : "Download Official Medical ID PDF"}
            </motion.button>
          </div>
        </aside>

        {/* Right: Detailed Editable Form */}
        <form onSubmit={handleSave} className="space-y-6 lg:col-span-8">
          {/* 1. Identity, Contact & Vitals */}
          <section className="comic-surface p-4 sm:p-7">
            <div className="flex items-center gap-2 border-b-2 border-zinc-900/10 pb-3">
              <UserCheck className="h-4 w-4 text-zinc-900" />
              <h2 className="text-sm font-bold text-zinc-900">
                1. Identity, Contact & Core Vitals
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div>
                <label className="font-semibold text-zinc-700">{t.fullName}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Phone number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-zinc-700">Date of Birth</label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="comic-input mt-1 min-h-[40px] w-full px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-zinc-700">Age (yrs)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="28"
                    className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-zinc-700">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="comic-input mt-1 min-h-[40px] w-full px-2.5 text-xs"
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-zinc-700">Blood Group</label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="comic-input mt-1 min-h-[40px] w-full px-2.5 text-xs"
                  >
                    <option value="">—</option>
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-zinc-700">Height (cm)</label>
                  <input
                    type="number"
                    min={30}
                    max={250}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="172"
                    className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-zinc-700">Weight (kg)</label>
                  <input
                    type="number"
                    min={2}
                    max={300}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="68"
                    className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-zinc-700">Usual BP</label>
                  <input
                    type="text"
                    value={bloodPressure}
                    onChange={(e) => setBloodPressure(e.target.value)}
                    placeholder="120/80"
                    className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-zinc-700">Fasting Sugar</label>
                  <input
                    type="text"
                    value={bloodSugar}
                    onChange={(e) => setBloodSugar(e.target.value)}
                    placeholder="92 mg/dL"
                    className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-zinc-700">Home city</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Nashik, Indore, Pune..."
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Full address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, area, pincode"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-1 font-semibold text-zinc-800 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={organDonor}
                  onChange={(e) => setOrganDonor(e.target.checked)}
                  className="h-4 w-4 rounded border-2 border-zinc-900 accent-zinc-900"
                />
                Registered Organ Donor
              </label>
            </div>
          </section>

          {/* 2. Medical History, Family History & Lifestyle */}
          <section className="comic-surface p-4 sm:p-7">
            <div className="flex items-center gap-2 border-b-2 border-zinc-900/10 pb-3">
              <HeartPulse className="h-4 w-4 text-rose-600" />
              <h2 className="text-sm font-bold text-zinc-900">
                2. Medical History, Family History & Lifestyle
              </h2>
            </div>

            <div className="mt-4 space-y-5 text-xs">
              <div>
                <p className="font-semibold text-zinc-700">Chronic / Ongoing Conditions</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {COMMON_CONDITIONS.map((cond) => {
                    const active = conditions.includes(cond);
                    return (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => toggleItem(cond, conditions, setConditions)}
                        className={`min-h-[32px] rounded-full border-2 border-zinc-900 px-3 py-1 text-xs font-bold ${
                          active ? "bg-amber-200 shadow-[2px_2px_0px_#18181b]" : "bg-[#FAF9F7]"
                        }`}
                      >
                        {cond}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={customCondition}
                    onChange={(e) => setCustomCondition(e.target.value)}
                    placeholder="Add custom condition..."
                    className="comic-input min-h-[36px] flex-1 px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      addTag(customCondition, conditions, setConditions, () =>
                        setCustomCondition("")
                      )
                    }
                    className="comic-btn inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-white px-3 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
              </div>

              <div>
                <p className="font-semibold text-zinc-700">Family Medical History</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {FAMILY_HISTORY_OPTIONS.map((fh) => {
                    const active = familyHistory.includes(fh);
                    return (
                      <button
                        key={fh}
                        type="button"
                        onClick={() => toggleItem(fh, familyHistory, setFamilyHistory)}
                        className={`min-h-[32px] rounded-full border-2 border-zinc-900 px-3 py-1 text-xs font-bold ${
                          active ? "bg-violet-200 shadow-[2px_2px_0px_#18181b]" : "bg-[#FAF9F7]"
                        }`}
                      >
                        {fh}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="font-semibold text-zinc-700">Vaccination Records</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {VACCINE_OPTIONS.map((v) => {
                    const active = vaccinations.includes(v);
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => toggleItem(v, vaccinations, setVaccinations)}
                        className={`min-h-[32px] rounded-full border-2 border-zinc-900 px-3 py-1 text-xs font-bold ${
                          active ? "bg-emerald-200 shadow-[2px_2px_0px_#18181b]" : "bg-[#FAF9F7]"
                        }`}
                      >
                        {v}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-zinc-700">Known Allergies</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {allergies.map((a) => (
                      <span
                        key={a}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-800"
                      >
                        {a}
                        <button
                          type="button"
                          onClick={() =>
                            setAllergies((prev) => prev.filter((x) => x !== a))
                          }
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={newAllergy}
                      onChange={(e) => setNewAllergy(e.target.value)}
                      placeholder="e.g. Penicillin, Sulfa..."
                      className="comic-input min-h-[36px] flex-1 px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addTag(newAllergy, allergies, setAllergies, () => setNewAllergy(""))
                      }
                      className="comic-btn min-h-[36px] rounded-xl bg-white px-3 font-bold"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div>
                  <p className="font-semibold text-zinc-700">Regular Medications</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {medications.map((m) => (
                      <span
                        key={m}
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-900 bg-[#FAF9F7] px-2.5 py-0.5 text-xs font-bold text-zinc-800"
                      >
                        {m}
                        <button
                          type="button"
                          onClick={() =>
                            setMedications((prev) => prev.filter((x) => x !== m))
                          }
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={newMedication}
                      onChange={(e) => setNewMedication(e.target.value)}
                      placeholder="e.g. Metformin 500mg..."
                      className="comic-input min-h-[36px] flex-1 px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addTag(newMedication, medications, setMedications, () =>
                          setNewMedication("")
                        )
                      }
                      className="comic-btn min-h-[36px] rounded-xl bg-white px-3 font-bold"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-zinc-700">Smoking / Tobacco</label>
                  <select
                    value={smokingStatus}
                    onChange={(e) => setSmokingStatus(e.target.value)}
                    className="comic-input mt-1 min-h-[38px] w-full px-2.5 text-xs"
                  >
                    <option value="">Prefer not to say / Select</option>
                    <option value="Never">Never</option>
                    <option value="Former">Former</option>
                    <option value="Occasional">Occasional</option>
                    <option value="Regular">Regular</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-zinc-700">Alcohol Use</label>
                  <select
                    value={alcoholUse}
                    onChange={(e) => setAlcoholUse(e.target.value)}
                    className="comic-input mt-1 min-h-[38px] w-full px-2.5 text-xs"
                  >
                    <option value="">Prefer not to say / Select</option>
                    <option value="None">None</option>
                    <option value="Occasional">Occasional</option>
                    <option value="Regular">Regular</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-zinc-700">Past Surgeries</label>
                  <textarea
                    rows={3}
                    value={pastSurgeries}
                    onChange={(e) => setPastSurgeries(e.target.value)}
                    placeholder="Year and procedure details..."
                    className="comic-input mt-1 w-full p-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-zinc-700">Clinical Notes</label>
                  <textarea
                    rows={3}
                    value={medicalNotes}
                    onChange={(e) => setMedicalNotes(e.target.value)}
                    placeholder="Important context for emergency doctors..."
                    className="comic-input mt-1 w-full p-2.5 text-xs"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 3. Primary Doctor & Preferred Hospital */}
          <section className="comic-surface p-4 sm:p-7">
            <div className="flex items-center gap-2 border-b-2 border-zinc-900/10 pb-3">
              <Stethoscope className="h-4 w-4 text-zinc-900" />
              <h2 className="text-sm font-bold text-zinc-900">
                3. Primary Doctor & Preferred Hospital
              </h2>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <div>
                <label className="font-semibold text-zinc-700">Family Doctor Name</label>
                <input
                  type="text"
                  value={primaryDoctorName}
                  onChange={(e) => setPrimaryDoctorName(e.target.value)}
                  placeholder="Dr. Kulkarni"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Doctor Phone</label>
                <input
                  type="tel"
                  value={primaryDoctorPhone}
                  onChange={(e) => setPrimaryDoctorPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Preferred Hospital</label>
                <input
                  type="text"
                  value={preferredHospital}
                  onChange={(e) => setPreferredHospital(e.target.value)}
                  placeholder="Sahyadri / Wockhardt..."
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
            </div>
          </section>

          {/* 4. Insurance, TPA & Emergency Contact */}
          <section className="comic-surface p-4 sm:p-7">
            <div className="flex items-center gap-2 border-b-2 border-zinc-900/10 pb-3">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-zinc-900">
                4. Insurance Policy, TPA & Emergency Contact
              </h2>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div>
                <label className="font-semibold text-zinc-700">{t.defaultCoverage}</label>
                <select
                  value={defaultScheme}
                  onChange={(e) => setDefaultScheme(e.target.value as SchemeType)}
                  className="comic-input mt-1 min-h-[40px] w-full px-2.5 text-xs"
                >
                  <option value="PRIVATE_INSURANCE">{t.schemePrivate}</option>
                  <option value="PM_JAY">{t.schemePmjay}</option>
                  <option value="CGHS">{t.schemeCghs}</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-zinc-700">{t.roomLimit}</label>
                <select
                  value={defaultRoomLimit}
                  onChange={(e) => setDefaultRoomLimit(Number(e.target.value))}
                  className="comic-input mt-1 min-h-[40px] w-full px-2.5 text-xs"
                >
                  <option value={3000}>₹3,000 {t.perDay}</option>
                  <option value={5000}>₹5,000 {t.perDay}</option>
                  <option value={8000}>₹8,000 {t.perDay}</option>
                  <option value={100000}>{t.noLimit}</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-zinc-700">Insurance Company</label>
                <input
                  type="text"
                  value={insurerName}
                  onChange={(e) => setInsurerName(e.target.value)}
                  placeholder="Star Health, HDFC Ergo..."
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">TPA Name</label>
                <input
                  type="text"
                  value={tpaName}
                  onChange={(e) => setTpaName(e.target.value)}
                  placeholder="Medi Assist, Paramount..."
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Policy Number</label>
                <input
                  type="text"
                  value={policyNumber}
                  onChange={(e) => setPolicyNumber(e.target.value)}
                  placeholder="POL-XXXX-2026"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Policy Renewal Date</label>
                <input
                  type="date"
                  value={policyRenewalDate}
                  onChange={(e) => setPolicyRenewalDate(e.target.value)}
                  className="comic-input mt-1 min-h-[40px] w-full px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Sum Insured (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={sumInsured}
                  onChange={(e) => setSumInsured(e.target.value)}
                  placeholder="500000"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Nominee Name</label>
                <input
                  type="text"
                  value={nomineeName}
                  onChange={(e) => setNomineeName(e.target.value)}
                  placeholder="Spouse / parent name"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">ABHA / Ayushman ID</label>
                <input
                  type="text"
                  value={abhaId}
                  onChange={(e) => setAbhaId(e.target.value)}
                  placeholder="14-XXXX-XXXX-XXXX"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">{t.preferredLang}</label>
                <select
                  value={preferredLang}
                  onChange={(e) => setPreferredLang(e.target.value as "en" | "hi")}
                  className="comic-input mt-1 min-h-[40px] w-full px-2.5 text-xs"
                >
                  <option value="en">English</option>
                  <option value="hi">हिंदी</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Emergency Contact Name</label>
                <input
                  type="text"
                  value={emergencyName}
                  onChange={(e) => setEmergencyName(e.target.value)}
                  placeholder="Family member name"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-zinc-700">Emergency Contact Phone</label>
                <input
                  type="tel"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="comic-input mt-1 min-h-[40px] w-full px-3 text-sm"
                />
              </div>
            </div>
          </section>

          {errorMsg && (
            <p className="rounded-xl border-2 border-zinc-900 bg-rose-100 px-4 py-3 text-xs font-bold text-rose-900">
              {errorMsg}
            </p>
          )}

          {savedBanner && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_CRISP}
              className="comic-card-sm flex items-center gap-2 bg-emerald-100 px-4 py-3 text-xs font-bold text-zinc-900"
            >
              <Check className="h-4 w-4 text-emerald-800" />
              Your complete medical and insurance profile has been saved permanently.
            </motion.div>
          )}

          <div className="flex justify-end">
            <motion.button
              type="submit"
              disabled={saving}
              whileTap={SQUASH_TAP}
              transition={SPRING_TACTILE}
              className="comic-btn min-h-[44px] w-full rounded-xl bg-emerald-300 px-8 py-2.5 text-sm font-bold text-zinc-900 disabled:opacity-50 sm:w-auto"
            >
              {saving ? t.saving : "Save Complete Medical Profile"}
            </motion.button>
          </div>
        </form>
      </div>
    </div>
  );
}
