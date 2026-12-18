export type LineStatus =
  | "FAIR"
  | "OVERCHARGED"
  | "IRDAI_NON_PAYABLE"
  | "DUPLICATE"
  | "CAP_BREACH";

export type SchemeType = "PM_JAY" | "PRIVATE_INSURANCE" | "CGHS";

export interface AuditedLineItem {
  id: string;
  date: string;
  category: string;
  description: string;
  quantity: number;
  status: LineStatus;
  billed_amount: number;
  fair_amount: number;
  overcharge_amount: number;
  rule_citation?: string | null;
  explanation: string;
  explanation_hi?: string | null;
}

export interface StgDocumentCheck {
  id: string;
  document_name: string;
  document_name_hi?: string | null;
  required_by: string;
  present: boolean;
  risk_impact: number;
  reason: string;
  reason_hi?: string | null;
}

export interface TinyFishStep {
  timestamp: string;
  stage: "INIT" | "PORTAL_LOOKUP" | "CAP_VERIFY" | "TPA_CHECK" | "DONE" | "WARN";
  message: string;
  source_url?: string | null;
}

export interface AuditReport {
  audit_id: string;
  audited_at_ist: string;
  hospital_name: string;
  patient_alias: string;
  admission_days: number;
  procedure_name: string;
  procedure_name_hi?: string | null;
  icd10_code: string;
  pmjay_code: string;
  scheme: SchemeType;
  policy_room_limit: number;
  total_billed: number;
  total_fair: number;
  total_overcharge: number;
  savings_percent: number;
  initial_rejection_risk: number;
  optimized_rejection_risk: number;
  proportionate_deduction_warning?: string | null;
  proportionate_deduction_warning_hi?: string | null;
  summary_en: string;
  summary_hi: string;
  line_items: AuditedLineItem[];
  stg_checks: StgDocumentCheck[];
  tinyfish_steps: TinyFishStep[];
  execution_mode: "TINYFISH_LIVE" | "REGULATORY_SANDBOX";
  storage_ref: string;
  from_cache?: boolean;
}

export interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

export interface MedicalProfile {
  age?: number | null;
  date_of_birth?: string | null;
  gender?: string | null;
  phone?: string | null;
  address?: string | null;
  blood_group?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  blood_pressure?: string | null;
  blood_sugar_fasting?: string | null;
  smoking_status?: string | null;
  alcohol_use?: string | null;
  organ_donor?: boolean;
  city?: string | null;
  chronic_conditions: string[];
  family_history: string[];
  allergies: string[];
  current_medications: string[];
  vaccination_records: string[];
  past_surgeries?: string | null;
  medical_notes?: string | null;
  primary_doctor_name?: string | null;
  primary_doctor_phone?: string | null;
  preferred_hospital?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  tpa_name?: string | null;
  policy_number?: string | null;
  policy_renewal_date?: string | null;
  sum_insured?: number | null;
  nominee_name?: string | null;
  abha_id?: string | null;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role?: "user" | "admin";
  default_scheme: SchemeType;
  default_room_limit: number;
  preferred_lang: "en" | "hi";
  insurer_name?: string | null;
  saved_bills_count: number;
  documents_count: number;
  plan_tier: "FREE" | "PLUS" | "PRO";
  ai_credits: number;
  medical_profile: MedicalProfile;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface SavedAuditSummary {
  audit_id: string;
  created_at: string;
  source_name: string;
  hospital_name: string;
  procedure_name: string;
  scheme: SchemeType;
  total_billed: number;
  total_fair: number;
  total_overcharge: number;
  savings_percent: number;
  has_original_file?: boolean;
}

export interface MedicalDocumentItem {
  id: string;
  title: string;
  category: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  hospital_name?: string | null;
  doc_date?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  updated_at: string;
  message_count: number;
}

export interface AiMessageItem {
  id: number;
  role: "user" | "assistant";
  content: string;
  powered_by?: string | null;
  created_at: string;
}

export interface AiConversationDetail {
  conversation: AiConversationSummary;
  messages: AiMessageItem[];
}

export interface AiSendMessageResponse {
  conversation_id: string;
  title: string;
  reply: string;
  powered_by: "gemini" | "local_fallback";
  remaining_credits: number;
  plan_tier: "FREE" | "PLUS" | "PRO";
}

export interface AiUpgradeResponse {
  plan_tier: "FREE" | "PLUS" | "PRO";
  ai_credits: number;
  added_credits: number;
}

export interface SavedAuditDetail {
  report: AuditReport;
  attached_doc_ids: string[];
  chat_history: ChatMsg[];
}

export interface DoctorQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface DoctorIntakeResponse {
  greeting: string;
  suspected_department: string;
  questions: DoctorQuestion[];
  profile_note?: string | null;
}

export interface HospitalCostEstimate {
  opd_fee: string;
  diagnostics_range: string;
  treatment_range: string;
  pmjay_estimate: string;
  cghs_estimate: string;
  private_estimate: string;
}

export interface HospitalRecommendation {
  id: string;
  name: string;
  area: string;
  city: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  eta_minutes: number;
  rating: number;
  hospital_type:
    | "Multi-Speciality"
    | "Super-Speciality"
    | "Government / Teaching"
    | "Specialty Clinic";
  matched_department: string;
  matched_department_hi: string;
  specialties: string[];
  pmjay_empaneled: boolean;
  cghs_empaneled: boolean;
  emergency_24x7: boolean;
  nabh_accredited: boolean;
  phone: string;
  address: string;
  why_recommended: string;
  why_recommended_hi: string;
  costs: HospitalCostEstimate;
  map_x: number;
  map_y: number;
  theme_color: string;
}

export interface HospitalRecommendResponse {
  location_label: string;
  center_lat: floatNumber;
  center_lon: floatNumber;
  recommended_department: string;
  recommended_department_hi: string;
  urgency: "routine" | "soon" | "urgent";
  triage_summary: string;
  triage_summary_hi: string;
  profile_notes: string[];
  questions_for_doctor: string[];
  hospitals: HospitalRecommendation[];
  powered_by: "gemini" | "clinical_rules";
  source: "live_osm" | "live_osm_plus_curated" | "curated_directory";
}

type floatNumber = number;

export interface OfficialRatesData {
  nppa_caps: Array<{
    item: string;
    ceiling_inr: number;
    citation: string;
  }>;
  irdai_non_payables: Array<{
    item: string;
    citation: string;
  }>;
  procedures: Array<{
    key: string;
    procedure_name: string;
    procedure_name_hi?: string | null;
    icd10_code: string;
    pmjay_code: string;
    private_fair_cap: number;
    cghs_cap: number;
    pmjay_package_cap: number;
    required_docs_count: number;
  }>;
}
