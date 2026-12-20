import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import tempfile
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Generator, Optional

from schemas import (
    AiConversationDetail,
    AiConversationSummary,
    AiMessageItem,
    AuditReport,
    ChatMessage,
    MedicalDocumentItem,
    MedicalProfile,
    SavedAuditDetail,
    SavedAuditSummary,
    UserProfile,
)

_CUSTOM_DATA_DIR = os.getenv("CLAIMSHIELD_DATA_DIR", "").strip()
_IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
if _CUSTOM_DATA_DIR:
    DATA_DIR = Path(_CUSTOM_DATA_DIR)
elif _IS_VERCEL:
    DATA_DIR = Path(tempfile.gettempdir()) / "claimshield" / "data"
else:
    DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "claimshield.db"

IST = timezone(timedelta(hours=5, minutes=30))

PLAN_CREDITS = {
    "PLUS": 100,
    "PRO": 500,
}

SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32
MAX_SESSIONS_PER_USER = 10
SESSION_TTL_DAYS = 7
_IDENTIFIER_RE = re.compile(r"^[a-z_][a-z0-9_]*$")
_ALLOWED_TABLES = {"users", "sessions", "audits", "chat_messages", "response_cache", "user_medical_profiles", "user_documents", "ai_conversations", "ai_messages"}
_DUMMY_SCRYPT_SALT = b"\x00" * 16


def _is_configured_admin_email(norm_email: str) -> bool:
    raw = os.getenv("ADMIN_EMAILS", "")
    admins = {e.strip().lower() for e in raw.split(",") if e.strip()}
    return bool(norm_email and norm_email.lower() in admins)


def _hash_session_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _now_iso() -> str:
    return datetime.now(IST).isoformat()


@contextmanager
def get_conn() -> Generator[sqlite3.Connection, None, None]:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA busy_timeout = 5000")
        conn.execute("PRAGMA secure_delete = ON")
        yield conn
        conn.commit()
    finally:
        conn.close()


def _ensure_column(
    conn: sqlite3.Connection, table: str, column: str, col_def: str
) -> None:
    if table not in _ALLOWED_TABLES or not _IDENTIFIER_RE.fullmatch(column):
        raise ValueError(f"Unsafe SQL identifier: {table}.{column}")
    cols = {
        r["name"]
        for r in conn.execute(f"PRAGMA table_info({table})").fetchall()
    }
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}")


def init_db() -> None:
    """Create and migrate SQLite tables idempotently without losing data."""
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                default_scheme TEXT NOT NULL DEFAULT 'PRIVATE_INSURANCE',
                default_room_limit REAL NOT NULL DEFAULT 5000.0,
                preferred_lang TEXT NOT NULL DEFAULT 'en',
                insurer_name TEXT,
                plan_tier TEXT NOT NULL DEFAULT 'FREE',
                ai_credits INTEGER NOT NULL DEFAULT 10,
                role TEXT NOT NULL DEFAULT 'user',
                preview_upgraded INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS audits (
                audit_id TEXT PRIMARY KEY,
                user_id TEXT,
                bill_hash TEXT NOT NULL,
                source_name TEXT NOT NULL,
                hospital_name TEXT NOT NULL,
                procedure_name TEXT NOT NULL,
                scheme TEXT NOT NULL,
                policy_room_limit REAL NOT NULL,
                total_billed REAL NOT NULL,
                total_fair REAL NOT NULL,
                total_overcharge REAL NOT NULL,
                savings_percent REAL NOT NULL,
                report_json TEXT NOT NULL,
                attached_docs_json TEXT NOT NULL,
                original_file_path TEXT,
                original_mime TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE INDEX IF NOT EXISTS idx_audits_user_created ON audits(user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_audits_hash ON audits(bill_hash);

            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                audit_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                powered_by TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (audit_id) REFERENCES audits(audit_id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_chat_audit ON chat_messages(audit_id, id ASC);

            CREATE TABLE IF NOT EXISTS response_cache (
                cache_key TEXT PRIMARY KEY,
                cache_type TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                hit_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_medical_profiles (
                user_id TEXT PRIMARY KEY,
                age INTEGER,
                date_of_birth TEXT,
                gender TEXT,
                phone TEXT,
                address TEXT,
                blood_group TEXT,
                height_cm REAL,
                weight_kg REAL,
                blood_pressure TEXT,
                blood_sugar_fasting TEXT,
                smoking_status TEXT,
                alcohol_use TEXT,
                organ_donor INTEGER NOT NULL DEFAULT 0,
                city TEXT,
                chronic_conditions_json TEXT NOT NULL DEFAULT '[]',
                family_history_json TEXT NOT NULL DEFAULT '[]',
                allergies_json TEXT NOT NULL DEFAULT '[]',
                current_medications_json TEXT NOT NULL DEFAULT '[]',
                vaccination_records_json TEXT NOT NULL DEFAULT '[]',
                past_surgeries TEXT,
                medical_notes TEXT,
                primary_doctor_name TEXT,
                primary_doctor_phone TEXT,
                preferred_hospital TEXT,
                emergency_contact_name TEXT,
                emergency_contact_phone TEXT,
                tpa_name TEXT,
                policy_number TEXT,
                policy_renewal_date TEXT,
                sum_insured REAL,
                nominee_name TEXT,
                abha_id TEXT,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS user_documents (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                filename TEXT NOT NULL,
                stored_path TEXT NOT NULL,
                mime_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                hospital_name TEXT,
                doc_date TEXT,
                notes TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_docs_user ON user_documents(user_id, created_at DESC);

            CREATE TABLE IF NOT EXISTS ai_conversations (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_ai_conv_user ON ai_conversations(user_id, updated_at DESC);

            CREATE TABLE IF NOT EXISTS ai_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                conversation_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                powered_by TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON ai_messages(conversation_id, id ASC);
            """
        )

        # Idempotent migrations for pre-existing claimshield.db databases
        _ensure_column(conn, "users", "plan_tier", "TEXT NOT NULL DEFAULT 'FREE'")
        _ensure_column(conn, "users", "ai_credits", "INTEGER NOT NULL DEFAULT 10")
        _ensure_column(conn, "users", "role", "TEXT NOT NULL DEFAULT 'user'")
        _ensure_column(conn, "users", "preview_upgraded", "INTEGER NOT NULL DEFAULT 0")
        _ensure_column(conn, "audits", "original_file_path", "TEXT")
        _ensure_column(conn, "audits", "original_mime", "TEXT")

        med_cols = [
            ("date_of_birth", "TEXT"),
            ("phone", "TEXT"),
            ("address", "TEXT"),
            ("blood_pressure", "TEXT"),
            ("blood_sugar_fasting", "TEXT"),
            ("smoking_status", "TEXT"),
            ("alcohol_use", "TEXT"),
            ("organ_donor", "INTEGER NOT NULL DEFAULT 0"),
            ("family_history_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("vaccination_records_json", "TEXT NOT NULL DEFAULT '[]'"),
            ("primary_doctor_name", "TEXT"),
            ("primary_doctor_phone", "TEXT"),
            ("preferred_hospital", "TEXT"),
            ("tpa_name", "TEXT"),
            ("policy_renewal_date", "TEXT"),
            ("nominee_name", "TEXT"),
        ]
        for col, col_def in med_cols:
            _ensure_column(conn, "user_medical_profiles", col, col_def)


def _hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${digest.hex()}"


def _verify_password(password: str, stored: str) -> tuple[bool, bool]:
    """Return (is_valid, needs_rehash). Transparently supports legacy PBKDF2 hashes."""
    try:
        if stored.startswith("scrypt$"):
            _, n_s, r_s, p_s, salt_hex, expected_hex = stored.split("$", 5)
            n_val, r_val, p_val = int(n_s), int(r_s), int(p_s)
            actual = hashlib.scrypt(
                password.encode("utf-8"),
                salt=bytes.fromhex(salt_hex),
                n=n_val,
                r=r_val,
                p=p_val,
                dklen=len(bytes.fromhex(expected_hex)),
            )
            ok = hmac.compare_digest(actual.hex(), expected_hex)
            needs_rehash = (n_val < SCRYPT_N) or (r_val < SCRYPT_R) or (p_val < SCRYPT_P)
            return ok, (ok and needs_rehash)

        # Legacy PBKDF2-SHA256 fallback (120k iterations)
        salt_hex, expected_hex = stored.split(":", 1)
        actual = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            120_000,
        )
        ok = hmac.compare_digest(actual.hex(), expected_hex)
        return ok, ok
    except Exception:
        return False, False


def _safe_json_list(raw: Optional[str]) -> list[str]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).strip() for x in parsed if str(x).strip()]
    except Exception:
        pass
    return []


def _load_medical_profile(conn: sqlite3.Connection, user_id: str) -> MedicalProfile:
    row = conn.execute(
        "SELECT * FROM user_medical_profiles WHERE user_id = ?", (user_id,)
    ).fetchone()
    if not row:
        return MedicalProfile()
    keys = set(row.keys())

    def _g(k: str):
        return row[k] if k in keys else None

    return MedicalProfile(
        age=_g("age"),
        date_of_birth=_g("date_of_birth"),
        gender=_g("gender"),
        phone=_g("phone"),
        address=_g("address"),
        blood_group=_g("blood_group"),
        height_cm=_g("height_cm"),
        weight_kg=_g("weight_kg"),
        blood_pressure=_g("blood_pressure"),
        blood_sugar_fasting=_g("blood_sugar_fasting"),
        smoking_status=_g("smoking_status"),
        alcohol_use=_g("alcohol_use"),
        organ_donor=bool(_g("organ_donor") or 0),
        city=_g("city"),
        chronic_conditions=_safe_json_list(_g("chronic_conditions_json")),
        family_history=_safe_json_list(_g("family_history_json")),
        allergies=_safe_json_list(_g("allergies_json")),
        current_medications=_safe_json_list(_g("current_medications_json")),
        vaccination_records=_safe_json_list(_g("vaccination_records_json")),
        past_surgeries=_g("past_surgeries"),
        medical_notes=_g("medical_notes"),
        primary_doctor_name=_g("primary_doctor_name"),
        primary_doctor_phone=_g("primary_doctor_phone"),
        preferred_hospital=_g("preferred_hospital"),
        emergency_contact_name=_g("emergency_contact_name"),
        emergency_contact_phone=_g("emergency_contact_phone"),
        tpa_name=_g("tpa_name"),
        policy_number=_g("policy_number"),
        policy_renewal_date=_g("policy_renewal_date"),
        sum_insured=_g("sum_insured"),
        nominee_name=_g("nominee_name"),
        abha_id=_g("abha_id"),
    )


def _clean_list(items: list[str]) -> list[str]:
    return [x.strip() for x in items if x.strip()]


def _upsert_medical_profile(
    conn: sqlite3.Connection, user_id: str, med: MedicalProfile
) -> None:
    conn.execute(
        """
        INSERT INTO user_medical_profiles (
            user_id, age, date_of_birth, gender, phone, address, blood_group,
            height_cm, weight_kg, blood_pressure, blood_sugar_fasting,
            smoking_status, alcohol_use, organ_donor, city,
            chronic_conditions_json, family_history_json, allergies_json,
            current_medications_json, vaccination_records_json,
            past_surgeries, medical_notes, primary_doctor_name,
            primary_doctor_phone, preferred_hospital, emergency_contact_name,
            emergency_contact_phone, tpa_name, policy_number,
            policy_renewal_date, sum_insured, nominee_name, abha_id, updated_at
        ) VALUES (
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?,
            ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?, ?
        )
        ON CONFLICT(user_id) DO UPDATE SET
            age = excluded.age,
            date_of_birth = excluded.date_of_birth,
            gender = excluded.gender,
            phone = excluded.phone,
            address = excluded.address,
            blood_group = excluded.blood_group,
            height_cm = excluded.height_cm,
            weight_kg = excluded.weight_kg,
            blood_pressure = excluded.blood_pressure,
            blood_sugar_fasting = excluded.blood_sugar_fasting,
            smoking_status = excluded.smoking_status,
            alcohol_use = excluded.alcohol_use,
            organ_donor = excluded.organ_donor,
            city = excluded.city,
            chronic_conditions_json = excluded.chronic_conditions_json,
            family_history_json = excluded.family_history_json,
            allergies_json = excluded.allergies_json,
            current_medications_json = excluded.current_medications_json,
            vaccination_records_json = excluded.vaccination_records_json,
            past_surgeries = excluded.past_surgeries,
            medical_notes = excluded.medical_notes,
            primary_doctor_name = excluded.primary_doctor_name,
            primary_doctor_phone = excluded.primary_doctor_phone,
            preferred_hospital = excluded.preferred_hospital,
            emergency_contact_name = excluded.emergency_contact_name,
            emergency_contact_phone = excluded.emergency_contact_phone,
            tpa_name = excluded.tpa_name,
            policy_number = excluded.policy_number,
            policy_renewal_date = excluded.policy_renewal_date,
            sum_insured = excluded.sum_insured,
            nominee_name = excluded.nominee_name,
            abha_id = excluded.abha_id,
            updated_at = excluded.updated_at
        """,
        (
            user_id,
            med.age,
            med.date_of_birth.strip() if med.date_of_birth else None,
            med.gender.strip() if med.gender else None,
            med.phone.strip() if med.phone else None,
            med.address.strip() if med.address else None,
            med.blood_group.strip() if med.blood_group else None,
            med.height_cm,
            med.weight_kg,
            med.blood_pressure.strip() if med.blood_pressure else None,
            med.blood_sugar_fasting.strip() if med.blood_sugar_fasting else None,
            med.smoking_status.strip() if med.smoking_status else None,
            med.alcohol_use.strip() if med.alcohol_use else None,
            1 if med.organ_donor else 0,
            med.city.strip() if med.city else None,
            json.dumps(_clean_list(med.chronic_conditions), ensure_ascii=False),
            json.dumps(_clean_list(med.family_history), ensure_ascii=False),
            json.dumps(_clean_list(med.allergies), ensure_ascii=False),
            json.dumps(_clean_list(med.current_medications), ensure_ascii=False),
            json.dumps(_clean_list(med.vaccination_records), ensure_ascii=False),
            med.past_surgeries.strip() if med.past_surgeries else None,
            med.medical_notes.strip() if med.medical_notes else None,
            med.primary_doctor_name.strip() if med.primary_doctor_name else None,
            med.primary_doctor_phone.strip() if med.primary_doctor_phone else None,
            med.preferred_hospital.strip() if med.preferred_hospital else None,
            med.emergency_contact_name.strip() if med.emergency_contact_name else None,
            med.emergency_contact_phone.strip() if med.emergency_contact_phone else None,
            med.tpa_name.strip() if med.tpa_name else None,
            med.policy_number.strip() if med.policy_number else None,
            med.policy_renewal_date.strip() if med.policy_renewal_date else None,
            med.sum_insured,
            med.nominee_name.strip() if med.nominee_name else None,
            med.abha_id.strip() if med.abha_id else None,
            _now_iso(),
        ),
    )


def _row_to_profile(conn: sqlite3.Connection, row: sqlite3.Row) -> UserProfile:
    cnt_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM audits WHERE user_id = ?", (row["id"],)
    ).fetchone()
    doc_cnt_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM user_documents WHERE user_id = ?", (row["id"],)
    ).fetchone()
    med = _load_medical_profile(conn, row["id"])
    keys = set(row.keys())
    plan_tier = row["plan_tier"] if "plan_tier" in keys and row["plan_tier"] else "FREE"
    ai_credits = int(row["ai_credits"]) if "ai_credits" in keys and row["ai_credits"] is not None else 10
    role = row["role"] if "role" in keys and row["role"] in ("user", "admin") else "user"
    return UserProfile(
        id=row["id"],
        name=row["name"],
        email=row["email"],
        role=role,
        default_scheme=row["default_scheme"],
        default_room_limit=float(row["default_room_limit"]),
        preferred_lang=row["preferred_lang"],
        insurer_name=row["insurer_name"],
        saved_bills_count=int(cnt_row["cnt"]) if cnt_row else 0,
        documents_count=int(doc_cnt_row["cnt"]) if doc_cnt_row else 0,
        plan_tier=plan_tier,
        ai_credits=ai_credits,
        medical_profile=med,
    )


def _create_session(conn: sqlite3.Connection, user_id: str) -> str:
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_session_token(raw_token)
    now = datetime.now(IST)
    expires = now + timedelta(days=SESSION_TTL_DAYS)

    # Purge expired sessions for this user and enforce max active session cap
    conn.execute(
        "DELETE FROM sessions WHERE user_id = ? AND expires_at < ?",
        (user_id, now.isoformat()),
    )
    conn.execute(
        "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token_hash, user_id, now.isoformat(), expires.isoformat()),
    )
    conn.execute(
        """
        DELETE FROM sessions
        WHERE user_id = ? AND token NOT IN (
            SELECT token FROM sessions
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT ?
        )
        """,
        (user_id, user_id, MAX_SESSIONS_PER_USER),
    )
    return raw_token


def create_user(
    name: str,
    email: str,
    password: str,
    default_scheme: str,
    default_room_limit: float,
    preferred_lang: str,
    insurer_name: Optional[str],
    medical_profile: Optional[MedicalProfile] = None,
) -> tuple[str, UserProfile]:
    norm_email = email.strip().lower()
    user_id = f"usr_{uuid.uuid4().hex[:12]}"
    now = _now_iso()
    pw_hash = _hash_password(password)
    assigned_role = "admin" if _is_configured_admin_email(norm_email) else "user"

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", (norm_email,)
        ).fetchone()
        if existing:
            raise ValueError("An account with this email already exists.")

        conn.execute(
            """
            INSERT INTO users (
                id, name, email, password_hash, default_scheme,
                default_room_limit, preferred_lang, insurer_name,
                plan_tier, ai_credits, role, preview_upgraded, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'FREE', 10, ?, 0, ?, ?)
            """,
            (
                user_id,
                name.strip(),
                norm_email,
                pw_hash,
                default_scheme,
                default_room_limit,
                preferred_lang,
                insurer_name.strip() if insurer_name else None,
                assigned_role,
                now,
                now,
            ),
        )
        if medical_profile is not None:
            _upsert_medical_profile(conn, user_id, medical_profile)
        token = _create_session(conn, user_id)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        assert row is not None
        return token, _row_to_profile(conn, row)


def authenticate_user(email: str, password: str) -> tuple[str, UserProfile] | None:
    norm_email = email.strip().lower()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?", (norm_email,)
        ).fetchone()
        if not row:
            # Equalize timing to mitigate user-enumeration timing attacks
            hashlib.scrypt(
                password.encode("utf-8"),
                salt=_DUMMY_SCRYPT_SALT,
                n=SCRYPT_N,
                r=SCRYPT_R,
                p=SCRYPT_P,
                dklen=SCRYPT_DKLEN,
            )
            return None

        valid, needs_rehash = _verify_password(password, row["password_hash"])
        if not valid:
            return None

        if needs_rehash:
            new_hash = _hash_password(password)
            conn.execute(
                "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
                (new_hash, _now_iso(), row["id"]),
            )

        if _is_configured_admin_email(norm_email) and row["role"] != "admin":
            conn.execute(
                "UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?",
                (_now_iso(), row["id"]),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (row["id"],)).fetchone()
            assert row is not None

        token = _create_session(conn, row["id"])
        return token, _row_to_profile(conn, row)


def get_user_by_token(token: Optional[str]) -> UserProfile | None:
    if not token:
        return None
    token_hash = _hash_session_token(token)
    with get_conn() as conn:
        sess = conn.execute(
            "SELECT token, user_id, expires_at FROM sessions WHERE token = ? OR token = ?",
            (token_hash, token),
        ).fetchone()
        if not sess:
            return None
        stored_tok = sess["token"]
        try:
            if datetime.fromisoformat(sess["expires_at"]) < datetime.now(IST):
                conn.execute("DELETE FROM sessions WHERE token = ?", (stored_tok,))
                return None
        except Exception:
            conn.execute("DELETE FROM sessions WHERE token = ?", (stored_tok,))
            return None

        # Transparently upgrade legacy unhashed session token to SHA-256 hash at rest
        if stored_tok != token_hash:
            conn.execute(
                "UPDATE sessions SET token = ? WHERE token = ?",
                (token_hash, stored_tok),
            )

        row = conn.execute(
            "SELECT * FROM users WHERE id = ?", (sess["user_id"],)
        ).fetchone()
        if not row:
            return None
        return _row_to_profile(conn, row)


def update_user_profile(
    user_id: str,
    name: Optional[str],
    default_scheme: Optional[str],
    default_room_limit: Optional[float],
    preferred_lang: Optional[str],
    insurer_name: Optional[str],
    medical_profile: Optional[MedicalProfile] = None,
) -> UserProfile | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            return None

        new_name = name.strip() if name is not None else row["name"]
        new_scheme = default_scheme if default_scheme is not None else row["default_scheme"]
        new_limit = (
            float(default_room_limit)
            if default_room_limit is not None
            else float(row["default_room_limit"])
        )
        new_lang = preferred_lang if preferred_lang is not None else row["preferred_lang"]
        new_insurer = (
            (insurer_name.strip() or None)
            if insurer_name is not None
            else row["insurer_name"]
        )

        conn.execute(
            """
            UPDATE users
            SET name = ?, default_scheme = ?, default_room_limit = ?,
                preferred_lang = ?, insurer_name = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_name, new_scheme, new_limit, new_lang, new_insurer, _now_iso(), user_id),
        )
        if medical_profile is not None:
            _upsert_medical_profile(conn, user_id, medical_profile)
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        assert updated is not None
        return _row_to_profile(conn, updated)


def delete_session(token: Optional[str]) -> None:
    if not token:
        return
    token_hash = _hash_session_token(token)
    with get_conn() as conn:
        conn.execute(
            "DELETE FROM sessions WHERE token = ? OR token = ?",
            (token_hash, token),
        )


# --- Audited Hospital Bills ---


def save_audit_record(
    report: AuditReport,
    bill_hash: str,
    source_name: str,
    user_id: Optional[str],
    original_file_path: Optional[str] = None,
    original_mime: Optional[str] = None,
) -> None:
    initial_attached = [d.id for d in report.stg_checks if d.present]
    with get_conn() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO audits (
                audit_id, user_id, bill_hash, source_name, hospital_name,
                procedure_name, scheme, policy_room_limit, total_billed,
                total_fair, total_overcharge, savings_percent, report_json,
                attached_docs_json, original_file_path, original_mime, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                report.audit_id,
                user_id,
                bill_hash,
                source_name,
                report.hospital_name,
                report.procedure_name,
                report.scheme,
                report.policy_room_limit,
                report.total_billed,
                report.total_fair,
                report.total_overcharge,
                report.savings_percent,
                report.model_dump_json(),
                json.dumps(initial_attached),
                original_file_path,
                original_mime,
                _now_iso(),
            ),
        )


def list_user_audits(user_id: str, limit: int = 40) -> list[SavedAuditSummary]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT audit_id, created_at, source_name, hospital_name, procedure_name,
                   scheme, total_billed, total_fair, total_overcharge, savings_percent,
                   original_file_path
            FROM audits
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (user_id, limit),
        ).fetchall()
        return [
            SavedAuditSummary(
                audit_id=r["audit_id"],
                created_at=r["created_at"],
                source_name=r["source_name"],
                hospital_name=r["hospital_name"],
                procedure_name=r["procedure_name"],
                scheme=r["scheme"],
                total_billed=float(r["total_billed"]),
                total_fair=float(r["total_fair"]),
                total_overcharge=float(r["total_overcharge"]),
                savings_percent=float(r["savings_percent"]),
                has_original_file=bool(
                    r["original_file_path"] and Path(r["original_file_path"]).exists()
                ),
            )
            for r in rows
        ]


def get_audit_with_state(
    audit_id: str,
    user_id: Optional[str] = None,
    is_admin: bool = False,
) -> SavedAuditDetail | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM audits WHERE audit_id = ?", (audit_id,)
        ).fetchone()
        if not row:
            return None
        if row["user_id"] and not is_admin and user_id != row["user_id"]:
            return None

        report = AuditReport(**json.loads(row["report_json"]))
        attached = json.loads(row["attached_docs_json"])
        chat_rows = conn.execute(
            "SELECT role, content FROM chat_messages WHERE audit_id = ? ORDER BY id ASC",
            (audit_id,),
        ).fetchall()
        history = [ChatMessage(role=c["role"], content=c["content"]) for c in chat_rows]
        return SavedAuditDetail(
            report=report,
            attached_doc_ids=attached,
            chat_history=history,
        )


def get_audit_original_file(
    audit_id: str,
    user_id: Optional[str] = None,
    is_admin: bool = False,
) -> tuple[str, str, str] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id, source_name, original_file_path, original_mime FROM audits WHERE audit_id = ?",
            (audit_id,),
        ).fetchone()
        if not row:
            return None
        if row["user_id"] and not is_admin and user_id != row["user_id"]:
            return None
        fpath = row["original_file_path"]
        if not fpath or not Path(fpath).exists():
            return None
        return (
            fpath,
            row["source_name"] or "bill.pdf",
            row["original_mime"] or "application/octet-stream",
        )


def update_audit_attached_docs(
    audit_id: str,
    attached_doc_ids: list[str],
    user_id: Optional[str],
    is_admin: bool = False,
) -> bool:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id FROM audits WHERE audit_id = ?", (audit_id,)
        ).fetchone()
        if not row:
            return False
        if row["user_id"] and not is_admin and user_id != row["user_id"]:
            return False
        conn.execute(
            "UPDATE audits SET attached_docs_json = ? WHERE audit_id = ?",
            (json.dumps(attached_doc_ids), audit_id),
        )
        return True


def update_audit_report(
    audit_id: str,
    report: AuditReport,
    user_id: Optional[str] = None,
    is_admin: bool = False,
) -> bool:
    """Update an existing audit report in place after verifying ownership."""
    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id FROM audits WHERE audit_id = ?", (audit_id,)
        ).fetchone()
        if not row:
            return False
        if row["user_id"] and not is_admin and user_id != row["user_id"]:
            return False
        conn.execute(
            """
            UPDATE audits
            SET scheme = ?, policy_room_limit = ?, total_billed = ?, total_fair = ?,
                total_overcharge = ?, savings_percent = ?, report_json = ?
            WHERE audit_id = ?
            """,
            (
                report.scheme,
                report.policy_room_limit,
                report.total_billed,
                report.total_fair,
                report.total_overcharge,
                report.savings_percent,
                report.model_dump_json(),
                audit_id,
            ),
        )
        return True


def delete_audit_record(
    audit_id: str,
    user_id: str,
    is_admin: bool = False,
) -> bool:
    with get_conn() as conn:
        if is_admin:
            row = conn.execute(
                "SELECT original_file_path FROM audits WHERE audit_id = ?",
                (audit_id,),
            ).fetchone()
        else:
            row = conn.execute(
                "SELECT original_file_path FROM audits WHERE audit_id = ? AND user_id = ?",
                (audit_id, user_id),
            ).fetchone()
        if not row:
            return False
        fpath = row["original_file_path"]
        if is_admin:
            cur = conn.execute("DELETE FROM audits WHERE audit_id = ?", (audit_id,))
        else:
            cur = conn.execute(
                "DELETE FROM audits WHERE audit_id = ? AND user_id = ?",
                (audit_id, user_id),
            )
        if fpath and Path(fpath).exists():
            try:
                Path(fpath).unlink()
            except Exception:
                pass
        return cur.rowcount > 0


def append_chat_message(
    audit_id: str,
    role: str,
    content: str,
    powered_by: Optional[str] = None,
    user_id: Optional[str] = None,
    is_admin: bool = False,
) -> bool:
    """Append a chat message only if caller owns the audit (or audit is anonymous)."""
    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id FROM audits WHERE audit_id = ?", (audit_id,)
        ).fetchone()
        if not row:
            return True
        if row["user_id"] and not is_admin and user_id != row["user_id"]:
            return False
        conn.execute(
            """
            INSERT INTO chat_messages (audit_id, role, content, powered_by, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (audit_id, role, content, powered_by, _now_iso()),
        )
        return True


# --- Personal Medical Documents Vault ---


def save_user_document(
    user_id: str,
    title: str,
    category: str,
    filename: str,
    stored_path: str,
    mime_type: str,
    size_bytes: int,
    hospital_name: Optional[str] = None,
    doc_date: Optional[str] = None,
    notes: Optional[str] = None,
) -> MedicalDocumentItem:
    doc_id = f"doc_{uuid.uuid4().hex[:12]}"
    created = _now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO user_documents (
                id, user_id, title, category, filename, stored_path,
                mime_type, size_bytes, hospital_name, doc_date, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                doc_id,
                user_id,
                title.strip(),
                category.strip(),
                filename,
                stored_path,
                mime_type,
                size_bytes,
                hospital_name.strip() if hospital_name else None,
                doc_date.strip() if doc_date else None,
                notes.strip() if notes else None,
                created,
            ),
        )
    return MedicalDocumentItem(
        id=doc_id,
        title=title.strip(),
        category=category.strip(),
        filename=filename,
        mime_type=mime_type,
        size_bytes=size_bytes,
        hospital_name=hospital_name.strip() if hospital_name else None,
        doc_date=doc_date.strip() if doc_date else None,
        notes=notes.strip() if notes else None,
        created_at=created,
    )


def list_user_documents(user_id: str) -> list[MedicalDocumentItem]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM user_documents WHERE user_id = ? ORDER BY created_at DESC",
            (user_id,),
        ).fetchall()
        return [
            MedicalDocumentItem(
                id=r["id"],
                title=r["title"],
                category=r["category"],
                filename=r["filename"],
                mime_type=r["mime_type"],
                size_bytes=int(r["size_bytes"]),
                hospital_name=r["hospital_name"],
                doc_date=r["doc_date"],
                notes=r["notes"],
                created_at=r["created_at"],
            )
            for r in rows
        ]


def get_user_document_file(
    doc_id: str, user_id: str
) -> tuple[str, str, str] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT stored_path, filename, mime_type FROM user_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        ).fetchone()
        if not row or not Path(row["stored_path"]).exists():
            return None
        return (row["stored_path"], row["filename"], row["mime_type"])


def delete_user_document(doc_id: str, user_id: str) -> bool:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT stored_path FROM user_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        ).fetchone()
        if not row:
            return False
        stored_path = row["stored_path"]
        cur = conn.execute(
            "DELETE FROM user_documents WHERE id = ? AND user_id = ?",
            (doc_id, user_id),
        )
        if stored_path and Path(stored_path).exists():
            try:
                Path(stored_path).unlink()
            except Exception:
                pass
        return cur.rowcount > 0


# --- Kavach AI Multi-Chat History & Credits ---


def create_ai_conversation(user_id: str, title: str) -> AiConversationSummary:
    conv_id = f"ai_{uuid.uuid4().hex[:12]}"
    now = _now_iso()
    clean_title = (title.strip()[:60] or "New Health Chat")
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO ai_conversations (id, user_id, title, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (conv_id, user_id, clean_title, now, now),
        )
    return AiConversationSummary(
        id=conv_id,
        title=clean_title,
        updated_at=now,
        message_count=0,
    )


def list_ai_conversations(user_id: str) -> list[AiConversationSummary]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT c.id, c.title, c.updated_at,
                   (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS msg_cnt
            FROM ai_conversations c
            WHERE c.user_id = ?
            ORDER BY c.updated_at DESC
            LIMIT 50
            """,
            (user_id,),
        ).fetchall()
        return [
            AiConversationSummary(
                id=r["id"],
                title=r["title"],
                updated_at=r["updated_at"],
                message_count=int(r["msg_cnt"]),
            )
            for r in rows
        ]


def get_ai_conversation(conv_id: str, user_id: str) -> AiConversationDetail | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?",
            (conv_id, user_id),
        ).fetchone()
        if not row:
            return None
        msg_rows = conn.execute(
            "SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC",
            (conv_id,),
        ).fetchall()
        msgs = [
            AiMessageItem(
                id=int(m["id"]),
                role=m["role"],
                content=m["content"],
                powered_by=m["powered_by"],
                created_at=m["created_at"],
            )
            for m in msg_rows
        ]
        summary = AiConversationSummary(
            id=row["id"],
            title=row["title"],
            updated_at=row["updated_at"],
            message_count=len(msgs),
        )
        return AiConversationDetail(conversation=summary, messages=msgs)


def append_ai_message(
    conv_id: str,
    role: str,
    content: str,
    powered_by: Optional[str] = None,
) -> None:
    now = _now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO ai_messages (conversation_id, role, content, powered_by, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (conv_id, role, content, powered_by, now),
        )
        conn.execute(
            "UPDATE ai_conversations SET updated_at = ? WHERE id = ?",
            (now, conv_id),
        )


def delete_ai_conversation(conv_id: str, user_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute(
            "DELETE FROM ai_conversations WHERE id = ? AND user_id = ?",
            (conv_id, user_id),
        )
        return cur.rowcount > 0


def consume_ai_credit(user_id: str) -> tuple[bool, int, str]:
    """Atomically deduct 1 AI credit only when balance > 0."""
    with get_conn() as conn:
        cur = conn.execute(
            """
            UPDATE users
            SET ai_credits = ai_credits - 1, updated_at = ?
            WHERE id = ? AND ai_credits > 0
            """,
            (_now_iso(), user_id),
        )
        row = conn.execute(
            "SELECT ai_credits, plan_tier FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        if not row:
            return False, 0, "FREE"
        tier = str(row["plan_tier"] or "FREE")
        if cur.rowcount != 1:
            return False, int(row["ai_credits"]), tier
        return True, int(row["ai_credits"]), tier


def upgrade_ai_plan(
    user_id: str,
    plan: str,
    is_admin: bool = False,
) -> tuple[str, int, int]:
    """Add credit pack and upgrade plan tier with single-use guard on preview upgrades."""
    with get_conn() as conn:
        if is_admin:
            added = PLAN_CREDITS.get(plan, 100)
            cur = conn.execute(
                "UPDATE users SET plan_tier = ?, ai_credits = ai_credits + ?, updated_at = ? WHERE id = ?",
                (plan, added, _now_iso(), user_id),
            )
            if cur.rowcount != 1:
                raise ValueError("User not found.")
            row = conn.execute(
                "SELECT ai_credits FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            assert row is not None
            return plan, int(row["ai_credits"]), added

        allow_preview = os.getenv("ALLOW_PREVIEW_UPGRADES", "true").strip().lower() == "true"
        if not allow_preview:
            raise PermissionError("Self-service preview upgrades are disabled.")

        added = min(PLAN_CREDITS.get(plan, 100), 100)
        cur = conn.execute(
            """
            UPDATE users
            SET plan_tier = ?, ai_credits = ai_credits + ?, preview_upgraded = 1, updated_at = ?
            WHERE id = ? AND COALESCE(preview_upgraded, 0) = 0
            """,
            (plan, added, _now_iso(), user_id),
        )
        if cur.rowcount != 1:
            raise PermissionError(
                "Preview upgrade already activated on this account. Contact an administrator to add more credits."
            )
        row = conn.execute(
            "SELECT ai_credits FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        assert row is not None
        return plan, int(row["ai_credits"]), added


# --- Admin-Only Database Helpers ---


def get_system_overview_admin() -> dict:
    with get_conn() as conn:
        users_cnt = int(conn.execute("SELECT COUNT(*) FROM users").fetchone()[0])
        admins_cnt = int(conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0])
        audits_cnt = int(conn.execute("SELECT COUNT(*) FROM audits").fetchone()[0])
        docs_cnt = int(conn.execute("SELECT COUNT(*) FROM user_documents").fetchone()[0])
        convs_cnt = int(conn.execute("SELECT COUNT(*) FROM ai_conversations").fetchone()[0])
        sessions_cnt = int(
            conn.execute(
                "SELECT COUNT(*) FROM sessions WHERE expires_at >= ?",
                (_now_iso(),),
            ).fetchone()[0]
        )
        cache_row = conn.execute(
            "SELECT COUNT(*), COALESCE(SUM(hit_count), 0) FROM response_cache"
        ).fetchone()
        return {
            "total_users": users_cnt,
            "admin_users": admins_cnt,
            "total_audits": audits_cnt,
            "total_documents": docs_cnt,
            "total_ai_conversations": convs_cnt,
            "active_sessions": sessions_cnt,
            "cache_entries": int(cache_row[0]) if cache_row else 0,
            "cache_hits": int(cache_row[1]) if cache_row else 0,
        }


def list_all_users_admin(limit: int = 100) -> list[dict]:
    safe_limit = max(1, min(500, int(limit)))
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT u.id, u.name, u.email, u.role, u.plan_tier, u.ai_credits, u.created_at,
                   (SELECT COUNT(*) FROM audits a WHERE a.user_id = u.id) AS bills_cnt,
                   (SELECT COUNT(*) FROM user_documents d WHERE d.user_id = u.id) AS docs_cnt
            FROM users u
            ORDER BY u.created_at DESC
            LIMIT ?
            """,
            (safe_limit,),
        ).fetchall()
        return [
            {
                "id": r["id"],
                "name": r["name"],
                "email": r["email"],
                "role": r["role"] if r["role"] in ("user", "admin") else "user",
                "plan_tier": r["plan_tier"] if r["plan_tier"] in ("FREE", "PLUS", "PRO") else "FREE",
                "ai_credits": int(r["ai_credits"] or 0),
                "saved_bills_count": int(r["bills_cnt"] or 0),
                "documents_count": int(r["docs_cnt"] or 0),
                "created_at": r["created_at"],
            }
            for r in rows
        ]


def update_user_role_admin(target_user_id: str, role: str) -> bool:
    if role not in ("user", "admin"):
        raise ValueError("Invalid role.")
    with get_conn() as conn:
        cur = conn.execute(
            "UPDATE users SET role = ?, updated_at = ? WHERE id = ?",
            (role, _now_iso(), target_user_id),
        )
        return cur.rowcount == 1


def adjust_user_credits_admin(
    target_user_id: str,
    delta: int,
    plan_tier: Optional[str] = None,
) -> tuple[str, int]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT plan_tier, ai_credits FROM users WHERE id = ?",
            (target_user_id,),
        ).fetchone()
        if not row:
            raise ValueError("User not found.")
        new_tier = plan_tier if plan_tier in ("FREE", "PLUS", "PRO") else str(row["plan_tier"] or "FREE")
        new_credits = max(0, int(row["ai_credits"] or 0) + int(delta))
        conn.execute(
            "UPDATE users SET plan_tier = ?, ai_credits = ?, updated_at = ? WHERE id = ?",
            (new_tier, new_credits, _now_iso(), target_user_id),
        )
        return new_tier, new_credits


def clear_response_cache_admin() -> int:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM response_cache")
        return cur.rowcount
