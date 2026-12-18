from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator

from services.security import (
    sanitize_str_list,
    sanitize_text,
    validate_email_format,
    validate_password_strength,
    validate_safe_id,
)

LineStatus = Literal[
    "FAIR",
    "OVERCHARGED",
    "IRDAI_NON_PAYABLE",
    "DUPLICATE",
    "CAP_BREACH",
]

SchemeType = Literal["PM_JAY", "PRIVATE_INSURANCE", "CGHS"]
UserRole = Literal["user", "admin"]


class BillLineItem(BaseModel):
    """Raw extracted hospital bill item prior to regulatory auditing."""

    id: str
    date: str
    category: str
    description: str
    quantity: int = 1
    billed_amount: float


class AuditedLineItem(BaseModel):
    """Hospital bill item annotated with fair benchmark and legal citation."""

    id: str
    date: str
    category: str
    description: str
    quantity: int = 1
    status: LineStatus
    billed_amount: float
    fair_amount: float
    overcharge_amount: float
    rule_citation: Optional[str] = None
    explanation: str
    explanation_hi: Optional[str] = None


class StgDocumentCheck(BaseModel):
    """Mandatory Standard Treatment Guideline (STG) attachment for claim approval."""

    id: str
    document_name: str
    document_name_hi: Optional[str] = None
    required_by: str
    present: bool
    risk_impact: int
    reason: str
    reason_hi: Optional[str] = None


class TinyFishStep(BaseModel):
    """Live regulatory portal verification step emitted over SSE."""

    timestamp: str
    stage: Literal["INIT", "PORTAL_LOOKUP", "CAP_VERIFY", "TPA_CHECK", "DONE", "WARN"]
    message: str
    source_url: Optional[str] = None


class AuditRequest(BaseModel):
    """Request payload for auditing a sample hospital bill or pasted bill text."""

    sample_id: Optional[str] = Field(default=None, max_length=64)
    raw_text: Optional[str] = Field(default=None, max_length=50000)
    policy_room_limit: float = Field(default=5000.0, ge=500.0, le=500000.0)
    scheme: SchemeType = "PRIVATE_INSURANCE"

    @field_validator("raw_text")
    @classmethod
    def _clean_raw_text(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_len=50000, allow_newlines=True)

    @field_validator("sample_id")
    @classmethod
    def _clean_sample_id(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_len=64, allow_newlines=False)


class AuditReport(BaseModel):
    """Complete hospital bill audit, rejection risk simulation, and appeal data."""

    audit_id: str
    audited_at_ist: str
    hospital_name: str
    patient_alias: str
    admission_days: int
    procedure_name: str
    procedure_name_hi: Optional[str] = None
    icd10_code: str
    pmjay_code: str
    scheme: SchemeType
    policy_room_limit: float
    total_billed: float
    total_fair: float
    total_overcharge: float
    savings_percent: float
    initial_rejection_risk: int = Field(..., ge=0, le=100)
    optimized_rejection_risk: int = Field(..., ge=0, le=100)
    proportionate_deduction_warning: Optional[str] = None
    proportionate_deduction_warning_hi: Optional[str] = None
    summary_en: str
    summary_hi: str
    line_items: list[AuditedLineItem]
    stg_checks: list[StgDocumentCheck]
    tinyfish_steps: list[TinyFishStep]
    execution_mode: Literal["TINYFISH_LIVE", "REGULATORY_SANDBOX"]
    storage_ref: str
    from_cache: bool = False


class ChatMessage(BaseModel):
    """Single message in the per-bill AI assistant conversation."""

    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


class BillChatRequest(BaseModel):
    """Request payload feeding the audited bill context + question to the assistant."""

    report: AuditReport
    question: str = Field(..., min_length=1, max_length=2000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=30)
    lang: Literal["en", "hi"] = "en"

    @field_validator("question")
    @classmethod
    def _clean_question(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_len=2000, allow_newlines=True) or ""
        if not cleaned:
            raise ValueError("Question cannot be empty.")
        return cleaned


class BillChatResponse(BaseModel):
    """Grounded assistant answer for the audited bill."""

    reply: str
    powered_by: Literal["gemini", "local_fallback"]
    from_cache: bool = False


class MedicalProfile(BaseModel):
    """Saved personal medical, vitals, history, doctor, and insurance card stored per user."""

    age: Optional[int] = Field(default=None, ge=0, le=120)
    date_of_birth: Optional[str] = Field(default=None, max_length=20)
    gender: Optional[str] = Field(default=None, max_length=32)
    phone: Optional[str] = Field(default=None, max_length=30)
    address: Optional[str] = Field(default=None, max_length=300)
    blood_group: Optional[str] = Field(default=None, max_length=12)
    height_cm: Optional[float] = Field(default=None, ge=30.0, le=260.0)
    weight_kg: Optional[float] = Field(default=None, ge=2.0, le=350.0)
    blood_pressure: Optional[str] = Field(default=None, max_length=24)
    blood_sugar_fasting: Optional[str] = Field(default=None, max_length=24)
    smoking_status: Optional[str] = Field(default=None, max_length=40)
    alcohol_use: Optional[str] = Field(default=None, max_length=40)
    organ_donor: bool = False
    city: Optional[str] = Field(default=None, max_length=80)
    chronic_conditions: list[str] = Field(default_factory=list)
    family_history: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    current_medications: list[str] = Field(default_factory=list)
    vaccination_records: list[str] = Field(default_factory=list)
    past_surgeries: Optional[str] = Field(default=None, max_length=500)
    medical_notes: Optional[str] = Field(default=None, max_length=1000)
    primary_doctor_name: Optional[str] = Field(default=None, max_length=100)
    primary_doctor_phone: Optional[str] = Field(default=None, max_length=30)
    preferred_hospital: Optional[str] = Field(default=None, max_length=120)
    emergency_contact_name: Optional[str] = Field(default=None, max_length=80)
    emergency_contact_phone: Optional[str] = Field(default=None, max_length=30)
    tpa_name: Optional[str] = Field(default=None, max_length=100)
    policy_number: Optional[str] = Field(default=None, max_length=80)
    policy_renewal_date: Optional[str] = Field(default=None, max_length=20)
    sum_insured: Optional[float] = Field(default=None, ge=0.0, le=100000000.0)
    nominee_name: Optional[str] = Field(default=None, max_length=80)
    abha_id: Optional[str] = Field(default=None, max_length=40)

    @field_validator(
        "date_of_birth",
        "gender",
        "phone",
        "address",
        "blood_group",
        "blood_pressure",
        "blood_sugar_fasting",
        "smoking_status",
        "alcohol_use",
        "city",
        "past_surgeries",
        "medical_notes",
        "primary_doctor_name",
        "primary_doctor_phone",
        "preferred_hospital",
        "emergency_contact_name",
        "emergency_contact_phone",
        "tpa_name",
        "policy_number",
        "policy_renewal_date",
        "nominee_name",
        "abha_id",
    )
    @classmethod
    def _clean_med_strings(cls, v: Optional[str], info) -> Optional[str]:
        allow_nl = info.field_name in {"past_surgeries", "medical_notes", "address"}
        limits = {
            "past_surgeries": 500,
            "medical_notes": 1000,
            "address": 300,
        }
        return sanitize_text(
            v,
            max_len=limits.get(info.field_name or "", 120),
            allow_newlines=allow_nl,
        )

    @field_validator(
        "chronic_conditions",
        "family_history",
        "allergies",
        "current_medications",
        "vaccination_records",
    )
    @classmethod
    def _clean_med_lists(cls, v: list[str]) -> list[str]:
        return sanitize_str_list(v, max_items=30, max_item_len=100)


class RegisterRequest(BaseModel):
    """Create a user profile."""

    name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    default_scheme: SchemeType = "PRIVATE_INSURANCE"
    default_room_limit: float = Field(default=5000.0, ge=500.0, le=500000.0)
    preferred_lang: Literal["en", "hi"] = "en"
    insurer_name: Optional[str] = Field(default=None, max_length=100)
    medical_profile: Optional[MedicalProfile] = None

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_len=80, allow_newlines=False) or ""
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters long.")
        return cleaned

    @field_validator("insurer_name")
    @classmethod
    def _clean_insurer(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_len=100, allow_newlines=False)

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        return validate_email_format(v)

    @field_validator("password")
    @classmethod
    def _check_password(cls, v: str) -> str:
        return validate_password_strength(v)


class LoginRequest(BaseModel):
    """Sign into an existing user profile."""

    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        return validate_email_format(v)


class ProfileUpdateRequest(BaseModel):
    """Update user profile defaults and saved medical information."""

    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    default_scheme: Optional[SchemeType] = None
    default_room_limit: Optional[float] = Field(default=None, ge=500.0, le=500000.0)
    preferred_lang: Optional[Literal["en", "hi"]] = None
    insurer_name: Optional[str] = Field(default=None, max_length=100)
    medical_profile: Optional[MedicalProfile] = None

    @field_validator("name")
    @classmethod
    def _clean_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = sanitize_text(v, max_len=80, allow_newlines=False) or ""
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters long.")
        return cleaned

    @field_validator("insurer_name")
    @classmethod
    def _clean_insurer(cls, v: Optional[str]) -> Optional[str]:
        return sanitize_text(v, max_len=100, allow_newlines=False)


class UserProfile(BaseModel):
    """Public user profile returned to frontend."""

    id: str
    name: str
    email: str
    role: UserRole = "user"
    default_scheme: SchemeType
    default_room_limit: float
    preferred_lang: Literal["en", "hi"]
    insurer_name: Optional[str] = None
    saved_bills_count: int = 0
    documents_count: int = 0
    plan_tier: Literal["FREE", "PLUS", "PRO"] = "FREE"
    ai_credits: int = 10
    medical_profile: MedicalProfile = Field(default_factory=MedicalProfile)


class AuthResponse(BaseModel):
    """Authentication response carrying session token and profile."""

    token: str
    user: UserProfile


class SavedAuditSummary(BaseModel):
    """Lightweight saved bill item shown in My Bills & Vault."""

    audit_id: str
    created_at: str
    source_name: str
    hospital_name: str
    procedure_name: str
    scheme: SchemeType
    total_billed: float
    total_fair: float
    total_overcharge: float
    savings_percent: float
    has_original_file: bool = False


class MedicalDocumentItem(BaseModel):
    """Saved personal medical record stored in ClaimShield Vault."""

    id: str
    title: str
    category: str
    filename: str
    mime_type: str
    size_bytes: int
    hospital_name: Optional[str] = None
    doc_date: Optional[str] = None
    notes: Optional[str] = None
    created_at: str


class AiConversationSummary(BaseModel):
    """Sidebar conversation item for Kavach AI."""

    id: str
    title: str
    updated_at: str
    message_count: int = 0


class AiMessageItem(BaseModel):
    """Single message in a Kavach AI conversation."""

    id: int
    role: Literal["user", "assistant"]
    content: str
    powered_by: Optional[str] = None
    created_at: str


class AiConversationDetail(BaseModel):
    """Full Kavach AI conversation with persisted history."""

    conversation: AiConversationSummary
    messages: list[AiMessageItem]


class AiSendMessageRequest(BaseModel):
    """Request payload for sending a message to Kavach AI."""

    conversation_id: Optional[str] = Field(default=None, max_length=64)
    message: str = Field(..., min_length=1, max_length=4000)
    lang: Literal["en", "hi"] = "en"

    @field_validator("conversation_id")
    @classmethod
    def _clean_conv_id(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        return validate_safe_id(v, "conversation ID")

    @field_validator("message")
    @classmethod
    def _clean_message(cls, v: str) -> str:
        cleaned = sanitize_text(v, max_len=4000, allow_newlines=True) or ""
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        return cleaned


class AiSendMessageResponse(BaseModel):
    """Kavach AI reply with updated credit balance."""

    conversation_id: str
    title: str
    reply: str
    powered_by: Literal["gemini", "local_fallback"]
    remaining_credits: int
    plan_tier: Literal["FREE", "PLUS", "PRO"]


class AiUpgradeRequest(BaseModel):
    """Instant credit pack activation for Kavach AI."""

    plan: Literal["PLUS", "PRO"]


class AiUpgradeResponse(BaseModel):
    """Updated tier and AI credit balance after upgrade."""

    plan_tier: Literal["FREE", "PLUS", "PRO"]
    ai_credits: int
    added_credits: int


class SavedAuditDetail(BaseModel):
    """Complete saved bill report, document checklist state, and chat history."""

    report: AuditReport
    attached_doc_ids: list[str]
    chat_history: list[ChatMessage]


class UpdateDocsRequest(BaseModel):
    """Persist user's checked medical paper IDs for an audited bill."""

    attached_doc_ids: list[str] = Field(default_factory=list, max_length=50)

    @field_validator("attached_doc_ids")
    @classmethod
    def _clean_doc_ids(cls, v: list[str]) -> list[str]:
        return [validate_safe_id(item, "document ID") for item in v[:50]]


class RecheckRequest(BaseModel):
    """Recalculate an existing saved bill under a different coverage or room cap."""

    scheme: SchemeType
    policy_room_limit: float = Field(default=5000.0, ge=500.0, le=500000.0)


class DoctorIntakeRequest(BaseModel):
    """Generate targeted doctor-style follow-up questions from chief complaint."""

    body_areas: list[str] = Field(default_factory=list, max_length=12)
    chief_complaint: str = Field(default="", max_length=1500)
    lang: Literal["en", "hi"] = "en"

    @field_validator("body_areas")
    @classmethod
    def _clean_areas(cls, v: list[str]) -> list[str]:
        return sanitize_str_list(v, max_items=12, max_item_len=40)

    @field_validator("chief_complaint")
    @classmethod
    def _clean_complaint(cls, v: str) -> str:
        return sanitize_text(v, max_len=1500, allow_newlines=True) or ""


class DoctorQuestion(BaseModel):
    """Single focused clinical question a doctor asks during intake."""

    id: str
    question: str
    options: list[str]


class DoctorIntakeResponse(BaseModel):
    """Doctor-style follow-up interview tailored to symptoms & saved medical ID."""

    greeting: str
    suspected_department: str
    questions: list[DoctorQuestion]
    profile_note: Optional[str] = None


class HospitalRecommendRequest(BaseModel):
    """Find nearby hospitals tailored to symptoms, pain, location, and medical history."""

    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    city: Optional[str] = Field(default=None, max_length=80)
    symptoms_text: str = Field(default="", max_length=2000)
    body_areas: list[str] = Field(default_factory=list, max_length=12)
    doctor_answers: dict[str, str] = Field(default_factory=dict)
    pain_level: int = Field(default=4, ge=1, le=10)
    duration: str = Field(default="1-3 days", max_length=60)
    scheme: SchemeType = "PRIVATE_INSURANCE"
    lang: Literal["en", "hi"] = "en"

    @field_validator("city", "duration")
    @classmethod
    def _clean_short_fields(cls, v: Optional[str], info) -> Optional[str]:
        return sanitize_text(v, max_len=80 if info.field_name == "city" else 60, allow_newlines=False)

    @field_validator("symptoms_text")
    @classmethod
    def _clean_symptoms(cls, v: str) -> str:
        return sanitize_text(v, max_len=2000, allow_newlines=True) or ""

    @field_validator("body_areas")
    @classmethod
    def _clean_areas(cls, v: list[str]) -> list[str]:
        return sanitize_str_list(v, max_items=12, max_item_len=40)

    @field_validator("doctor_answers")
    @classmethod
    def _clean_answers(cls, v: dict[str, str]) -> dict[str, str]:
        cleaned: dict[str, str] = {}
        for idx, (k, val) in enumerate(v.items()):
            if idx >= 20:
                break
            ck = sanitize_text(k, max_len=60, allow_newlines=False)
            cv = sanitize_text(val, max_len=240, allow_newlines=False)
            if ck and cv:
                cleaned[ck] = cv
        return cleaned


class HospitalCostEstimate(BaseModel):
    """Approximate patient cost breakdown for consultation and likely care."""

    opd_fee: str
    diagnostics_range: str
    treatment_range: str
    pmjay_estimate: str
    cghs_estimate: str
    private_estimate: str


class HospitalRecommendation(BaseModel):
    """Nearby hospital recommendation with cartoon map coords and pricing."""

    id: str
    name: str
    area: str
    city: str
    latitude: float
    longitude: float
    distance_km: float
    eta_minutes: int
    rating: float
    hospital_type: Literal[
        "Multi-Speciality",
        "Super-Speciality",
        "Government / Teaching",
        "Specialty Clinic",
    ]
    matched_department: str
    matched_department_hi: str
    specialties: list[str]
    pmjay_empaneled: bool
    cghs_empaneled: bool
    emergency_24x7: bool
    nabh_accredited: bool
    phone: str
    address: str
    why_recommended: str
    why_recommended_hi: str
    costs: HospitalCostEstimate
    map_x: float
    map_y: float
    theme_color: str


class HospitalRecommendResponse(BaseModel):
    """Symptom triage guidance + ranked nearby hospital recommendations."""

    location_label: str
    center_lat: float
    center_lon: float
    recommended_department: str
    recommended_department_hi: str
    urgency: Literal["routine", "soon", "urgent"]
    triage_summary: str
    triage_summary_hi: str
    profile_notes: list[str]
    questions_for_doctor: list[str]
    hospitals: list[HospitalRecommendation]
    powered_by: Literal["gemini", "clinical_rules"]
    source: Literal["live_osm", "live_osm_plus_curated", "curated_directory"]


class AdminRoleUpdateRequest(BaseModel):
    """Admin-only role assignment request."""

    role: UserRole


class AdminCreditsRequest(BaseModel):
    """Admin-only credit adjustment request."""

    delta_credits: int = Field(..., ge=-500, le=5000)
    plan_tier: Optional[Literal["FREE", "PLUS", "PRO"]] = None


class AdminUserSummary(BaseModel):
    """Admin user listing record (excludes password hashes and raw tokens)."""

    id: str
    name: str
    email: str
    role: UserRole
    plan_tier: Literal["FREE", "PLUS", "PRO"]
    ai_credits: int
    saved_bills_count: int
    documents_count: int
    created_at: str
