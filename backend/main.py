import json
import os
import re
import secrets
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import AsyncGenerator, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse

from schemas import (
    AdminCreditsRequest,
    AdminRoleUpdateRequest,
    AdminUserSummary,
    AiConversationDetail,
    AiConversationSummary,
    AiSendMessageRequest,
    AiSendMessageResponse,
    AiUpgradeRequest,
    AiUpgradeResponse,
    AuditReport,
    AuditRequest,
    AuthResponse,
    BillChatRequest,
    BillChatResponse,
    BillLineItem,
    DoctorIntakeRequest,
    DoctorIntakeResponse,
    HospitalRecommendRequest,
    HospitalRecommendResponse,
    LoginRequest,
    MedicalDocumentItem,
    ProfileUpdateRequest,
    RecheckRequest,
    RegisterRequest,
    SavedAuditDetail,
    SavedAuditSummary,
    SchemeType,
    TinyFishStep,
    UpdateDocsRequest,
    UserProfile,
)
from services.audit_engine import run_clinical_financial_audit
from services.aws_storage import save_audit
from services.bill_parser import extract_bill_from_text, parse_uploaded_file
from services.cache import cache_clear_memory, cache_get, cache_set, make_cache_key
from services.chat_assistant import answer_bill_question
from services.database import (
    adjust_user_credits_admin,
    append_ai_message,
    append_chat_message,
    authenticate_user,
    clear_response_cache_admin,
    consume_ai_credit,
    create_ai_conversation,
    create_user,
    delete_ai_conversation,
    delete_audit_record,
    delete_session,
    delete_user_document,
    get_ai_conversation,
    get_audit_original_file,
    get_audit_with_state,
    get_system_overview_admin,
    get_user_by_token,
    get_user_document_file,
    init_db,
    list_ai_conversations,
    list_all_users_admin,
    list_user_audits,
    list_user_documents,
    save_audit_record,
    save_user_document,
    update_audit_attached_docs,
    update_audit_report,
    update_user_profile,
    update_user_role_admin,
    upgrade_ai_plan,
)
from services.hospital_finder import generate_doctor_intake, recommend_hospitals
from services.kavach_ai import ask_kavach_ai
from services.pdf_generator import build_medical_profile_pdf, build_official_audit_pdf
from services.regulatory_db import (
    IRDAI_NON_PAYABLE_KEYWORDS,
    NPPA_PRICE_CAPS,
    PACKAGE_BENCHMARKS,
)
from services.security import (
    ALLOWED_BILL_EXTS,
    ALLOWED_DOC_EXTS,
    RateLimitMiddleware,
    SecurityHeadersMiddleware,
    ensure_path_within,
    get_client_ip,
    login_lockout,
    read_upload_limited,
    sanitize_text,
    validate_safe_id,
    validate_upload_bytes,
)
from services.tinyfish_client import stream_tinyfish_verification

_CUSTOM_VAULT_DIR = os.getenv("CLAIMSHIELD_VAULT_DIR", "").strip()
_IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
if _CUSTOM_VAULT_DIR:
    _VAULT_ROOT = Path(_CUSTOM_VAULT_DIR)
elif _IS_VERCEL:
    _VAULT_ROOT = Path(tempfile.gettempdir()) / "claimshield" / "vault"
else:
    _VAULT_ROOT = Path(__file__).resolve().parent / "vault"

VAULT_BILLS_DIR = _VAULT_ROOT / "bills"
VAULT_DOCS_DIR = _VAULT_ROOT / "docs"
VAULT_BILLS_DIR.mkdir(parents=True, exist_ok=True)
VAULT_DOCS_DIR.mkdir(parents=True, exist_ok=True)


def _safe_filename(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", name or "document.pdf").strip("._")
    return cleaned[:90] or "document.pdf"

def _new_audit_id() -> str:
    return f"CS-{datetime.now(IST).strftime('%Y%m%d')}-{secrets.token_hex(6).upper()}"


def _check_id(value: str, label: str) -> str:
    try:
        return validate_safe_id(value, label)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


load_dotenv()

IST = timezone(timedelta(hours=5, minutes=30))
APP_ENV = os.getenv("APP_ENV", "production").strip().lower()
ENABLE_DEV_DOCS = os.getenv("ENABLE_DEV_DOCS", "false").strip().lower() == "true"

app = FastAPI(
    title="ClaimShield API",
    description="Hospital Bill Overcharge Auditor, User Profiles & Insurance Claim Assistant",
    version="0.2.1",
    debug=False,
    docs_url="/docs" if ENABLE_DEV_DOCS else None,
    redoc_url="/redoc" if ENABLE_DEV_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_DEV_DOCS else None,
)

cors_origins = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if o.strip() and o.strip() != "*"
]
for _vercel_host_env in ("VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
    _vh = os.getenv(_vercel_host_env, "").strip()
    if _vh:
        _origin = f"https://{_vh}"
        if _origin not in cors_origins:
            cors_origins.append(_origin)
cors_origin_regex = os.getenv("CORS_ORIGIN_REGEX", "").strip() or None

# Ensure SQLite tables exist immediately on serverless cold starts
init_db()

# Middleware executes last-added-first:
# CORSMiddleware (outer) -> SecurityHeadersMiddleware -> RateLimitMiddleware (inner)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=cors_origin_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Session-Token", "Accept"],
    expose_headers=["Content-Disposition", "X-RateLimit-Limit", "X-RateLimit-Remaining"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred."},
    )


@app.on_event("startup")
def on_startup() -> None:
    init_db()


def _now_ist_time() -> str:
    return datetime.now(IST).strftime("%H:%M:%S")


def _now_ist_iso() -> str:
    return datetime.now(IST).strftime("%Y-%m-%d %H:%M:%S IST")


def _sse_packet(event_name: str, payload: dict) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def get_optional_user(
    x_session_token: Optional[str] = Header(default=None),
) -> Optional[UserProfile]:
    return get_user_by_token(x_session_token)


def require_user(
    x_session_token: Optional[str] = Header(default=None),
) -> UserProfile:
    user = get_user_by_token(x_session_token)
    if not user:
        raise HTTPException(status_code=401, detail="Please sign in to continue.")
    return user


def require_admin(
    user: UserProfile = Depends(require_user),
) -> UserProfile:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")
    return user


# --- Health ---


@app.get("/api/health")
async def health() -> dict:
    return {
        "status": "ok",
        "service": "claimshield-backend",
    }


# --- Hidden Admin Routes (RBAC: admin role required) ---


@app.get("/api/admin/overview", include_in_schema=False)
async def admin_overview(
    admin: UserProfile = Depends(require_admin),
) -> dict:
    return get_system_overview_admin()


@app.get(
    "/api/admin/users",
    response_model=dict[str, list[AdminUserSummary]],
    include_in_schema=False,
)
async def admin_list_users(
    limit: int = Query(default=100, ge=1, le=500),
    admin: UserProfile = Depends(require_admin),
) -> dict[str, list[AdminUserSummary]]:
    rows = list_all_users_admin(limit=limit)
    return {"users": [AdminUserSummary(**r) for r in rows]}


@app.patch("/api/admin/users/{target_user_id}/role", include_in_schema=False)
async def admin_update_role(
    target_user_id: str,
    req: AdminRoleUpdateRequest,
    admin: UserProfile = Depends(require_admin),
) -> dict:
    safe_target = _check_id(target_user_id, "user ID")
    if safe_target == admin.id and req.role != "admin":
        raise HTTPException(
            status_code=400,
            detail="Administrators cannot demote their own account.",
        )
    ok = update_user_role_admin(safe_target, req.role)
    if not ok:
        raise HTTPException(status_code=404, detail="User not found.")
    return {"ok": True, "user_id": safe_target, "role": req.role}


@app.post("/api/admin/users/{target_user_id}/credits", include_in_schema=False)
async def admin_adjust_credits(
    target_user_id: str,
    req: AdminCreditsRequest,
    admin: UserProfile = Depends(require_admin),
) -> dict:
    safe_target = _check_id(target_user_id, "user ID")
    try:
        new_tier, new_credits = adjust_user_credits_admin(
            safe_target, req.delta_credits, req.plan_tier
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {
        "ok": True,
        "user_id": safe_target,
        "plan_tier": new_tier,
        "ai_credits": new_credits,
    }


@app.post("/api/admin/cache/clear", include_in_schema=False)
async def admin_clear_cache(
    admin: UserProfile = Depends(require_admin),
) -> dict:
    db_deleted = clear_response_cache_admin()
    mem_deleted = cache_clear_memory()
    return {"ok": True, "db_entries_cleared": db_deleted, "memory_entries_cleared": mem_deleted}


# --- User Profiles & Auth ---


@app.post("/api/auth/register", response_model=AuthResponse)
async def register(req: RegisterRequest) -> AuthResponse:
    try:
        token, user = create_user(
            name=req.name,
            email=req.email,
            password=req.password,
            default_scheme=req.default_scheme,
            default_room_limit=req.default_room_limit,
            preferred_lang=req.preferred_lang,
            insurer_name=req.insurer_name,
            medical_profile=req.medical_profile,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return AuthResponse(token=token, user=user)


@app.post("/api/auth/login", response_model=AuthResponse)
async def login(req: LoginRequest, request: Request) -> AuthResponse:
    client_ip = get_client_ip(request)
    locked, retry_after = login_lockout.is_locked(client_ip, req.email)
    if locked:
        raise HTTPException(
            status_code=429,
            detail="Too many failed login attempts. Please wait a few minutes and try again.",
            headers={"Retry-After": str(retry_after)},
        )

    result = authenticate_user(req.email, req.password)
    if not result:
        now_locked, lock_secs = login_lockout.record_failure(client_ip, req.email)
        if now_locked:
            raise HTTPException(
                status_code=429,
                detail="Too many failed login attempts. Account sign-in is temporarily locked.",
                headers={"Retry-After": str(lock_secs)},
            )
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    login_lockout.clear(client_ip, req.email)
    token, user = result
    return AuthResponse(token=token, user=user)


@app.post("/api/auth/logout")
async def logout(x_session_token: Optional[str] = Header(default=None)) -> dict:
    delete_session(x_session_token)
    return {"ok": True}


@app.get("/api/profile", response_model=UserProfile)
async def get_profile(user: UserProfile = Depends(require_user)) -> UserProfile:
    return user


@app.get("/api/profile/pdf")
async def download_profile_pdf(user: UserProfile = Depends(require_user)) -> Response:
    pdf_bytes = build_medical_profile_pdf(user)
    fname = f"ClaimShield_Medical_ID_{_safe_filename(user.name)}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.patch("/api/profile", response_model=UserProfile)
async def patch_profile(
    req: ProfileUpdateRequest,
    user: UserProfile = Depends(require_user),
) -> UserProfile:
    updated = update_user_profile(
        user_id=user.id,
        name=req.name,
        default_scheme=req.default_scheme,
        default_room_limit=req.default_room_limit,
        preferred_lang=req.preferred_lang,
        insurer_name=req.insurer_name,
        medical_profile=req.medical_profile,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Profile not found.")
    return updated


# --- Saved Bill Audits ---


@app.get("/api/audits")
async def recent_audits(
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> dict[str, list[SavedAuditSummary]]:
    if not user:
        return {"audits": []}
    return {"audits": list_user_audits(user.id, limit=30)}


@app.get("/api/audits/{audit_id}", response_model=SavedAuditDetail)
async def get_audit(
    audit_id: str,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> SavedAuditDetail:
    safe_id = _check_id(audit_id, "audit ID")
    is_admin = bool(user and user.role == "admin")
    detail = get_audit_with_state(
        safe_id,
        user_id=user.id if user else None,
        is_admin=is_admin,
    )
    if not detail:
        raise HTTPException(status_code=404, detail="Saved bill not found.")
    return detail


@app.get("/api/audits/{audit_id}/pdf")
async def download_audit_pdf(
    audit_id: str,
    mode: str = Query(default="report"),
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> Response:
    safe_id = _check_id(audit_id, "audit ID")
    safe_mode = "letter" if mode == "letter" else "report"
    is_admin = bool(user and user.role == "admin")
    detail = get_audit_with_state(
        safe_id,
        user_id=user.id if user else None,
        is_admin=is_admin,
    )
    if not detail:
        raise HTTPException(status_code=404, detail="Saved bill not found.")
    pdf_bytes = build_official_audit_pdf(
        report=detail.report,
        attached_doc_ids=detail.attached_doc_ids,
        user=user,
        mode=safe_mode,
    )
    prefix = "ClaimShield_Dispute_Letter" if safe_mode == "letter" else "ClaimShield_Official_Report"
    fname = f"{prefix}_{_safe_filename(safe_id)}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.get("/api/audits/{audit_id}/original")
async def download_original_bill(
    audit_id: str,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> FileResponse:
    safe_id = _check_id(audit_id, "audit ID")
    is_admin = bool(user and user.role == "admin")
    found = get_audit_original_file(
        safe_id,
        user_id=user.id if user else None,
        is_admin=is_admin,
    )
    if not found:
        raise HTTPException(status_code=404, detail="Original uploaded file not found.")
    fpath, source_name, mime = found
    try:
        safe_path = ensure_path_within(fpath, VAULT_BILLS_DIR)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Original uploaded file not found.") from exc
    safe_name = _safe_filename(source_name)
    return FileResponse(
        path=str(safe_path),
        media_type=mime,
        filename=safe_name,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@app.patch("/api/audits/{audit_id}/docs")
async def update_docs(
    audit_id: str,
    req: UpdateDocsRequest,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> dict:
    safe_id = _check_id(audit_id, "audit ID")
    is_admin = bool(user and user.role == "admin")
    ok = update_audit_attached_docs(
        safe_id,
        req.attached_doc_ids,
        user_id=user.id if user else None,
        is_admin=is_admin,
    )
    if not ok:
        raise HTTPException(status_code=404, detail="Saved bill not found.")
    return {"ok": True}


@app.post("/api/audits/{audit_id}/recheck", response_model=AuditReport)
async def recheck_audit(
    audit_id: str,
    req: RecheckRequest,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> AuditReport:
    safe_id = _check_id(audit_id, "audit ID")
    is_admin = bool(user and user.role == "admin")
    detail = get_audit_with_state(
        safe_id,
        user_id=user.id if user else None,
        is_admin=is_admin,
    )
    if not detail:
        raise HTTPException(status_code=404, detail="Saved bill not found.")

    old = detail.report
    pmjay_to_key = {
        "MC001A": "cardiac_ptca",
        "MG012B": "dengue_icu",
        "SG014A": "lap_appendectomy",
    }
    benchmark_key = pmjay_to_key.get(old.pmjay_code, "cardiac_ptca")
    raw_items = [
        BillLineItem(
            id=i.id,
            date=i.date,
            category=i.category,
            description=i.description,
            quantity=i.quantity,
            billed_amount=i.billed_amount,
        )
        for i in old.line_items
    ]
    present_doc_ids = [d.id for d in old.stg_checks if d.present]

    audit_data = await run_clinical_financial_audit(
        hospital_name=old.hospital_name,
        patient_alias=old.patient_alias,
        admission_days=old.admission_days,
        benchmark_key=benchmark_key,
        present_doc_ids=present_doc_ids,
        raw_items=raw_items,
        scheme=req.scheme,
        policy_room_limit=req.policy_room_limit,
    )

    updated = AuditReport(
        audit_id=old.audit_id,
        audited_at_ist=old.audited_at_ist,
        hospital_name=old.hospital_name,
        patient_alias=old.patient_alias,
        admission_days=old.admission_days,
        procedure_name=audit_data["procedure_name"],
        procedure_name_hi=audit_data["procedure_name_hi"],
        icd10_code=audit_data["icd10_code"],
        pmjay_code=audit_data["pmjay_code"],
        scheme=req.scheme,
        policy_room_limit=req.policy_room_limit,
        total_billed=audit_data["total_billed"],
        total_fair=audit_data["total_fair"],
        total_overcharge=audit_data["total_overcharge"],
        savings_percent=audit_data["savings_percent"],
        initial_rejection_risk=audit_data["initial_rejection_risk"],
        optimized_rejection_risk=audit_data["optimized_rejection_risk"],
        proportionate_deduction_warning=audit_data["proportionate_deduction_warning"],
        proportionate_deduction_warning_hi=audit_data["proportionate_deduction_warning_hi"],
        summary_en=audit_data["summary_en"],
        summary_hi=audit_data["summary_hi"],
        line_items=audit_data["line_items"],
        stg_checks=audit_data["stg_checks"],
        tinyfish_steps=old.tinyfish_steps,
        execution_mode=old.execution_mode,
        storage_ref=old.storage_ref,
        from_cache=False,
    )
    updated.storage_ref = save_audit(updated)
    ok = update_audit_report(
        safe_id,
        updated,
        user_id=user.id if user else None,
        is_admin=is_admin,
    )
    if not ok:
        raise HTTPException(status_code=404, detail="Saved bill not found.")
    return updated


@app.delete("/api/audits/{audit_id}")
async def remove_audit(
    audit_id: str,
    user: UserProfile = Depends(require_user),
) -> dict:
    safe_id = _check_id(audit_id, "audit ID")
    deleted = delete_audit_record(
        safe_id,
        user.id,
        is_admin=(user.role == "admin"),
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Saved bill not found.")
    return {"ok": True}


# --- Bill Auditing (with Two-Layer Cache + SQLite Persistence) ---


def _build_report_from_cached(
    cached_payload: dict,
    user: Optional[UserProfile],
    bill_hash: str,
    source_name: str,
    original_file_path: Optional[str] = None,
    original_mime: Optional[str] = None,
) -> AuditReport:
    audit_id = _new_audit_id()
    data = dict(cached_payload)
    data["audit_id"] = audit_id
    data["audited_at_ist"] = _now_ist_iso()
    data["from_cache"] = True
    if user:
        data["patient_alias"] = user.name
    report = AuditReport(**data)
    report.storage_ref = save_audit(report)
    save_audit_record(
        report,
        bill_hash=bill_hash,
        source_name=source_name,
        user_id=user.id if user else None,
        original_file_path=original_file_path,
        original_mime=original_mime,
    )
    return report


@app.post("/api/audit/stream")
async def audit_stream(
    req: AuditRequest,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> StreamingResponse:
    async def event_generator() -> AsyncGenerator[str, None]:
        if not req.raw_text or not req.raw_text.strip():
            raise HTTPException(status_code=400, detail="Provide bill text to audit")

        bill_hash = make_cache_key(
            "audit_text", req.raw_text.strip(), req.scheme, req.policy_room_limit
        )
        cached = cache_get(bill_hash)
        if cached:
            report = _build_report_from_cached(
                cached, user, bill_hash, "Pasted hospital bill"
            )
            yield _sse_packet("report", report.model_dump())
            return

        parsed = extract_bill_from_text(req.raw_text)
        if not parsed["items"]:
            err_step = TinyFishStep(
                timestamp=_now_ist_time(),
                stage="WARN",
                message="Could not find any items with amounts. Try 'Item Name - 15000'.",
            )
            yield _sse_packet("error", err_step.model_dump())
            return

        steps: list[TinyFishStep] = []
        init_step = TinyFishStep(
            timestamp=_now_ist_time(),
            stage="INIT",
            message=f"Extracted {len(parsed['items'])} line items from {parsed['hospital_name']}.",
        )
        steps.append(init_step)
        yield _sse_packet("step", init_step.model_dump())

        audit_data = await run_clinical_financial_audit(
            hospital_name=parsed["hospital_name"],
            patient_alias=user.name if user else parsed["patient_alias"],
            admission_days=parsed["admission_days"],
            benchmark_key=parsed["benchmark_key"],
            present_doc_ids=parsed["present_doc_ids"],
            raw_items=parsed["items"],
            scheme=req.scheme,
            policy_room_limit=req.policy_room_limit,
        )

        flagged_items = [i for i in audit_data["line_items"] if i.status != "FAIR"]
        execution_mode = "REGULATORY_SANDBOX"

        async for item in stream_tinyfish_verification(
            procedure_name=audit_data["procedure_name"],
            pmjay_code=audit_data["pmjay_code"],
            scheme=req.scheme,
            flagged_items=flagged_items,
        ):
            if item["type"] == "step":
                st: TinyFishStep = item["step"]
                steps.append(st)
                yield _sse_packet("step", st.model_dump())
            elif item["type"] == "mode":
                execution_mode = item["execution_mode"]

        audit_id = _new_audit_id()
        done_step = TinyFishStep(
            timestamp=_now_ist_time(),
            stage="DONE",
            message=f"Audit complete ({audit_id}).",
        )
        steps.append(done_step)

        report = AuditReport(
            audit_id=audit_id,
            audited_at_ist=_now_ist_iso(),
            hospital_name=parsed["hospital_name"],
            patient_alias=user.name if user else parsed["patient_alias"],
            admission_days=parsed["admission_days"],
            procedure_name=audit_data["procedure_name"],
            procedure_name_hi=audit_data["procedure_name_hi"],
            icd10_code=audit_data["icd10_code"],
            pmjay_code=audit_data["pmjay_code"],
            scheme=req.scheme,
            policy_room_limit=req.policy_room_limit,
            total_billed=audit_data["total_billed"],
            total_fair=audit_data["total_fair"],
            total_overcharge=audit_data["total_overcharge"],
            savings_percent=audit_data["savings_percent"],
            initial_rejection_risk=audit_data["initial_rejection_risk"],
            optimized_rejection_risk=audit_data["optimized_rejection_risk"],
            proportionate_deduction_warning=audit_data["proportionate_deduction_warning"],
            proportionate_deduction_warning_hi=audit_data["proportionate_deduction_warning_hi"],
            summary_en=audit_data["summary_en"],
            summary_hi=audit_data["summary_hi"],
            line_items=audit_data["line_items"],
            stg_checks=audit_data["stg_checks"],
            tinyfish_steps=steps,
            execution_mode=execution_mode,  # type: ignore[arg-type]
            storage_ref=f"vault://audit/{audit_id}",
            from_cache=False,
        )
        report.storage_ref = save_audit(report)
        save_audit_record(
            report,
            bill_hash=bill_hash,
            source_name="Pasted hospital bill",
            user_id=user.id if user else None,
        )
        cache_set(bill_hash, "audit_text", report.model_dump(), ttl_seconds=86400)

        yield _sse_packet("report", report.model_dump())

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/audit/upload", response_model=AuditReport)
async def audit_upload(
    file: UploadFile = File(...),
    scheme: SchemeType = Form("PRIVATE_INSURANCE"),
    policy_room_limit: float = Form(5000.0),
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> AuditReport:
    if not (500.0 <= policy_room_limit <= 500000.0):
        raise HTTPException(status_code=400, detail="Invalid room rent limit.")

    content = await read_upload_limited(file, 10 * 1024 * 1024)
    source_name = _safe_filename(file.filename or "bill.pdf")
    _, original_mime = validate_upload_bytes(source_name, content, ALLOWED_BILL_EXTS)

    bill_hash = make_cache_key("audit_file", content, scheme, policy_room_limit)
    cached = cache_get(bill_hash)
    if cached:
        tmp_id = _new_audit_id()
        orig_path = VAULT_BILLS_DIR / f"{tmp_id}_{source_name}"
        orig_path.write_bytes(content)
        return _build_report_from_cached(
            cached,
            user,
            bill_hash,
            source_name,
            original_file_path=str(orig_path),
            original_mime=original_mime,
        )

    try:
        parsed = await parse_uploaded_file(source_name, content)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    audit_data = await run_clinical_financial_audit(
        hospital_name=parsed["hospital_name"],
        patient_alias=user.name if user else parsed["patient_alias"],
        admission_days=parsed["admission_days"],
        benchmark_key=parsed["benchmark_key"],
        present_doc_ids=parsed["present_doc_ids"],
        raw_items=parsed["items"],
        scheme=scheme,
        policy_room_limit=policy_room_limit,
    )

    steps = [
        TinyFishStep(
            timestamp=_now_ist_time(),
            stage="INIT",
            message=f"Parsed {len(parsed['items'])} line items from '{source_name}'.",
        ),
        TinyFishStep(
            timestamp=_now_ist_time(),
            stage="DONE",
            message=f"Audit complete: ₹{audit_data['total_overcharge']:,.0f} potential overcharges flagged.",
        ),
    ]

    audit_id = _new_audit_id()
    report = AuditReport(
        audit_id=audit_id,
        audited_at_ist=_now_ist_iso(),
        hospital_name=parsed["hospital_name"],
        patient_alias=user.name if user else parsed["patient_alias"],
        admission_days=parsed["admission_days"],
        procedure_name=audit_data["procedure_name"],
        procedure_name_hi=audit_data["procedure_name_hi"],
        icd10_code=audit_data["icd10_code"],
        pmjay_code=audit_data["pmjay_code"],
        scheme=scheme,
        policy_room_limit=policy_room_limit,
        total_billed=audit_data["total_billed"],
        total_fair=audit_data["total_fair"],
        total_overcharge=audit_data["total_overcharge"],
        savings_percent=audit_data["savings_percent"],
        initial_rejection_risk=audit_data["initial_rejection_risk"],
        optimized_rejection_risk=audit_data["optimized_rejection_risk"],
        proportionate_deduction_warning=audit_data["proportionate_deduction_warning"],
        proportionate_deduction_warning_hi=audit_data["proportionate_deduction_warning_hi"],
        summary_en=audit_data["summary_en"],
        summary_hi=audit_data["summary_hi"],
        line_items=audit_data["line_items"],
        stg_checks=audit_data["stg_checks"],
        tinyfish_steps=steps,
        execution_mode="REGULATORY_SANDBOX",
        storage_ref=f"vault://audit/{audit_id}",
        from_cache=False,
    )
    orig_path = VAULT_BILLS_DIR / f"{audit_id}_{source_name}"
    orig_path.write_bytes(content)
    report.storage_ref = save_audit(report)
    save_audit_record(
        report,
        bill_hash=bill_hash,
        source_name=source_name,
        user_id=user.id if user else None,
        original_file_path=str(orig_path),
        original_mime=original_mime,
    )
    cache_set(bill_hash, "audit_file", report.model_dump(), ttl_seconds=86400)
    return report


# --- Per-Bill AI Assistant Chat (with Cache + DB History) ---


@app.post("/api/audit/chat", response_model=BillChatResponse)
async def audit_chat(
    req: BillChatRequest,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> BillChatResponse:
    uid = user.id if user else None
    is_admin = bool(user and user.role == "admin")
    ok = append_chat_message(
        req.report.audit_id,
        "user",
        req.question,
        user_id=uid,
        is_admin=is_admin,
    )
    if not ok:
        raise HTTPException(
            status_code=403,
            detail="You do not have access to this bill audit.",
        )
    resp = await answer_bill_question(
        report=req.report,
        question=req.question,
        history=req.history,
        lang=req.lang,
        user=user,
    )
    append_chat_message(
        req.report.audit_id,
        "assistant",
        resp.reply,
        powered_by=resp.powered_by,
        user_id=uid,
        is_admin=is_admin,
    )
    return resp


# --- Nearby Hospitals & Doctor Intake + Official Price Guide ---


@app.post("/api/hospitals/intake-questions", response_model=DoctorIntakeResponse)
async def hospitals_intake_questions(
    req: DoctorIntakeRequest,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> DoctorIntakeResponse:
    return await generate_doctor_intake(req, user=user)


@app.post("/api/hospitals/recommend", response_model=HospitalRecommendResponse)
async def hospitals_recommend(
    req: HospitalRecommendRequest,
    user: Optional[UserProfile] = Depends(get_optional_user),
) -> HospitalRecommendResponse:
    return await recommend_hospitals(req, user=user)


@app.get("/api/rates")
async def official_rates() -> dict:
    nppa_seen: set[str] = set()
    nppa_caps: list[dict] = []
    for key, val in NPPA_PRICE_CAPS.items():
        cit = str(val["citation"])
        if cit in nppa_seen:
            continue
        nppa_seen.add(cit)
        nppa_caps.append(
            {
                "item": key.title(),
                "ceiling_inr": float(val["cap"]),
                "citation": cit,
            }
        )

    irdai_seen: set[str] = set()
    irdai_non_payables: list[dict] = []
    for kw, cit in IRDAI_NON_PAYABLE_KEYWORDS.items():
        if cit in irdai_seen:
            continue
        irdai_seen.add(cit)
        irdai_non_payables.append({"item": kw.title(), "citation": cit})

    procedures: list[dict] = []
    for key, pkg in PACKAGE_BENCHMARKS.items():
        procedures.append(
            {
                "key": key,
                "procedure_name": pkg["procedure_name"],
                "procedure_name_hi": pkg.get("procedure_name_hi"),
                "icd10_code": pkg["icd10_code"],
                "pmjay_code": pkg["pmjay_code"],
                "private_fair_cap": float(pkg["private_fair_procedure_cap"]),
                "cghs_cap": float(pkg["cghs_procedure_cap"]),
                "pmjay_package_cap": float(pkg["pmjay_package_cap"]),
                "required_docs_count": len(pkg.get("stg_checklist", [])),
            }
        )

    return {
        "nppa_caps": nppa_caps,
        "irdai_non_payables": irdai_non_payables,
        "procedures": procedures,
    }


# --- Personal Medical Documents Vault ---


@app.get("/api/documents")
async def get_documents(
    user: UserProfile = Depends(require_user),
) -> dict[str, list[MedicalDocumentItem]]:
    return {"documents": list_user_documents(user.id)}


@app.post("/api/documents/upload", response_model=MedicalDocumentItem)
async def upload_document(
    file: UploadFile = File(...),
    title: str = Form(...),
    category: str = Form("Lab Report"),
    hospital_name: Optional[str] = Form(None),
    doc_date: Optional[str] = Form(None),
    notes: Optional[str] = Form(None),
    user: UserProfile = Depends(require_user),
) -> MedicalDocumentItem:
    content = await read_upload_limited(file, 15 * 1024 * 1024)
    original_name = _safe_filename(file.filename or "record.pdf")
    _, safe_mime = validate_upload_bytes(original_name, content, ALLOWED_DOC_EXTS)

    clean_title = sanitize_text(title, max_len=120, allow_newlines=False) or ""
    if not clean_title:
        raise HTTPException(status_code=400, detail="Document title is required.")
    clean_category = sanitize_text(category, max_len=50, allow_newlines=False) or "Other"
    clean_hospital = sanitize_text(hospital_name, max_len=120, allow_newlines=False)
    clean_date = sanitize_text(doc_date, max_len=24, allow_newlines=False)
    clean_notes = sanitize_text(notes, max_len=500, allow_newlines=True)

    stored_name = f"{uuid.uuid4().hex[:10]}_{original_name}"
    stored_path = VAULT_DOCS_DIR / stored_name
    stored_path.write_bytes(content)

    return save_user_document(
        user_id=user.id,
        title=clean_title,
        category=clean_category,
        filename=original_name,
        stored_path=str(stored_path),
        mime_type=safe_mime,
        size_bytes=len(content),
        hospital_name=clean_hospital,
        doc_date=clean_date,
        notes=clean_notes,
    )


@app.get("/api/documents/{doc_id}/download")
async def download_document(
    doc_id: str,
    user: UserProfile = Depends(require_user),
) -> FileResponse:
    safe_doc_id = _check_id(doc_id, "document ID")
    found = get_user_document_file(safe_doc_id, user.id)
    if not found:
        raise HTTPException(status_code=404, detail="Document not found.")
    fpath, filename, mime = found
    try:
        safe_path = ensure_path_within(fpath, VAULT_DOCS_DIR)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Document not found.") from exc
    safe_name = _safe_filename(filename)
    return FileResponse(
        path=str(safe_path),
        media_type=mime,
        filename=safe_name,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@app.delete("/api/documents/{doc_id}")
async def remove_document(
    doc_id: str,
    user: UserProfile = Depends(require_user),
) -> dict:
    safe_doc_id = _check_id(doc_id, "document ID")
    ok = delete_user_document(safe_doc_id, user.id)
    if not ok:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"ok": True}


# --- Kavach AI Multi-Chat Assistant & Credits ---


@app.get("/api/ai/conversations")
async def ai_list_conversations(
    user: UserProfile = Depends(require_user),
) -> dict[str, list[AiConversationSummary]]:
    return {"conversations": list_ai_conversations(user.id)}


@app.get("/api/ai/conversations/{conv_id}", response_model=AiConversationDetail)
async def ai_get_conversation(
    conv_id: str,
    user: UserProfile = Depends(require_user),
) -> AiConversationDetail:
    safe_conv_id = _check_id(conv_id, "conversation ID")
    detail = get_ai_conversation(safe_conv_id, user.id)
    if not detail:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return detail


@app.delete("/api/ai/conversations/{conv_id}")
async def ai_delete_conversation(
    conv_id: str,
    user: UserProfile = Depends(require_user),
) -> dict:
    safe_conv_id = _check_id(conv_id, "conversation ID")
    ok = delete_ai_conversation(safe_conv_id, user.id)
    if not ok:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"ok": True}


@app.post("/api/ai/chat", response_model=AiSendMessageResponse)
async def ai_send_message(
    req: AiSendMessageRequest,
    user: UserProfile = Depends(require_user),
) -> AiSendMessageResponse:
    ok, remaining, tier = consume_ai_credit(user.id)
    if not ok:
        raise HTTPException(
            status_code=402,
            detail="You have used all your Kavach AI credits. Upgrade to Plus or Pro to continue chatting.",
        )

    conv_id = req.conversation_id
    conv_title = req.message.strip()[:52]
    history = []

    if conv_id:
        existing = get_ai_conversation(conv_id, user.id)
        if existing:
            conv_title = existing.conversation.title
            history = existing.messages
        else:
            created = create_ai_conversation(user.id, conv_title)
            conv_id = created.id
            conv_title = created.title
    else:
        created = create_ai_conversation(user.id, conv_title)
        conv_id = created.id
        conv_title = created.title

    append_ai_message(conv_id, "user", req.message.strip())
    reply_text, powered_by = await ask_kavach_ai(
        user=user,
        history=history,
        message=req.message.strip(),
        lang=req.lang,
    )
    append_ai_message(conv_id, "assistant", reply_text, powered_by=powered_by)

    return AiSendMessageResponse(
        conversation_id=conv_id,
        title=conv_title,
        reply=reply_text,
        powered_by=powered_by,  # type: ignore[arg-type]
        remaining_credits=remaining,
        plan_tier=tier,  # type: ignore[arg-type]
    )


@app.post("/api/ai/upgrade", response_model=AiUpgradeResponse)
async def ai_upgrade(
    req: AiUpgradeRequest,
    user: UserProfile = Depends(require_user),
) -> AiUpgradeResponse:
    try:
        new_tier, new_credits, added = upgrade_ai_plan(
            user.id,
            req.plan,
            is_admin=(user.role == "admin"),
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    return AiUpgradeResponse(
        plan_tier=new_tier,  # type: ignore[arg-type]
        ai_credits=new_credits,
        added_credits=added,
    )
