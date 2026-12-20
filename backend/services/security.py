import os
import re
import threading
import time
from collections import deque
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

# --- Input Sanitization & Validators ---

_SCRIPT_BLOCK_RE = re.compile(
    r"<\s*(script|style|iframe|object|embed|svg)\b[^>]*>.*?<\s*/\s*\1\s*>",
    re.IGNORECASE | re.DOTALL,
)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_DANGEROUS_PROTO_RE = re.compile(
    r"(?:javascript|vbscript)\s*:|data\s*:\s*text/html",
    re.IGNORECASE,
)
_EMAIL_RE = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}$")
_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{3,48}$")
_CTRL_NO_NL_RE = re.compile(r"[\x00-\x1f\x7f]+")
_CTRL_KEEP_NL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+")


def sanitize_text(
    value: Optional[str],
    max_len: int = 500,
    allow_newlines: bool = False,
) -> Optional[str]:
    """Strip HTML/script tags, dangerous URI schemes, and control chars safely."""
    if value is None:
        return None
    text = str(value)
    text = _SCRIPT_BLOCK_RE.sub("", text)
    text = _HTML_TAG_RE.sub("", text)
    text = _DANGEROUS_PROTO_RE.sub("", text)
    if allow_newlines:
        text = text.replace("\r\n", "\n").replace("\r", "\n")
        text = _CTRL_KEEP_NL_RE.sub("", text)
    else:
        text = _CTRL_NO_NL_RE.sub(" ", text)
    text = text.strip()
    if len(text) > max_len:
        text = text[:max_len]
    return text


def sanitize_str_list(
    items: list[str],
    max_items: int = 30,
    max_item_len: int = 100,
) -> list[str]:
    cleaned: list[str] = []
    for raw in items[:max_items]:
        s = sanitize_text(raw, max_len=max_item_len, allow_newlines=False)
        if s:
            cleaned.append(s)
    return cleaned


def validate_email_format(email: str) -> str:
    norm = (email or "").strip().lower()
    if not _EMAIL_RE.fullmatch(norm):
        raise ValueError("Please enter a valid email address.")
    return norm


def validate_password_strength(password: str) -> str:
    pw = password or ""
    if len(pw) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if len(pw) > 128:
        raise ValueError("Password must be at most 128 characters long.")
    if not re.search(r"[A-Za-z]", pw) or not re.search(r"\d", pw):
        raise ValueError("Password must contain at least one letter and one number.")
    return pw


def validate_safe_id(value: str, label: str = "ID") -> str:
    val = (value or "").strip()
    if not _SAFE_ID_RE.fullmatch(val):
        raise ValueError(f"Invalid {label} format.")
    return val


def ensure_path_within(file_path: str | Path, base_dir: Path) -> Path:
    """Resolve both paths and reject any traversal outside base_dir."""
    base_resolved = base_dir.resolve()
    target_resolved = Path(file_path).resolve()
    if not target_resolved.is_relative_to(base_resolved):
        raise ValueError("Invalid file path.")
    return target_resolved


# --- Safe File Upload Validation ---

ALLOWED_BILL_EXTS: set[str] = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".csv"}
ALLOWED_DOC_EXTS: set[str] = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt"}

SAFE_DOWNLOAD_MIMES: dict[str, str] = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".txt": "text/plain; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
}


async def read_upload_limited(upload_file: UploadFile, max_bytes: int) -> bytes:
    """Read uploaded file in chunks and abort immediately if size exceeds max_bytes."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 64 * 1024
    while True:
        chunk = await upload_file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            limit_mb = max(1, max_bytes // (1024 * 1024))
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds the {limit_mb} MB upload limit.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


def validate_upload_bytes(
    filename: str,
    content: bytes,
    allowed_exts: set[str],
) -> tuple[str, str]:
    """Validate file extension and magic bytes; return (safe_ext, safe_mime)."""
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    ext = Path(filename or "").suffix.lower()
    if ext not in allowed_exts:
        allowed_list = ", ".join(sorted(allowed_exts))
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type. Allowed types: {allowed_list}",
        )

    if ext == ".pdf":
        if not content.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="File content does not match a valid PDF document.",
            )
    elif ext == ".png":
        if not content.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(
                status_code=400,
                detail="File content does not match a valid PNG image.",
            )
    elif ext in {".jpg", ".jpeg"}:
        if not content.startswith(b"\xff\xd8\xff"):
            raise HTTPException(
                status_code=400,
                detail="File content does not match a valid JPEG image.",
            )
    elif ext == ".webp":
        if len(content) < 12 or content[:4] != b"RIFF" or content[8:12] != b"WEBP":
            raise HTTPException(
                status_code=400,
                detail="File content does not match a valid WebP image.",
            )
    elif ext in {".txt", ".csv"}:
        if b"\x00" in content:
            raise HTTPException(
                status_code=400,
                detail="Text file contains invalid binary data.",
            )
        try:
            content.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise HTTPException(
                status_code=400,
                detail="Text file must be valid UTF-8.",
            ) from exc

    return ext, SAFE_DOWNLOAD_MIMES.get(ext, "application/octet-stream")


# --- Client IP Resolution ---


def get_client_ip(request: Request) -> str:
    """Resolve client IP without blindly trusting spoofable X-Forwarded-For."""
    is_vercel = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
    trust_proxy = is_vercel or (
        os.getenv("TRUST_PROXY", "false").strip().lower() == "true"
    )
    if trust_proxy:
        xff = request.headers.get("x-forwarded-for", "")
        if xff:
            first = xff.split(",")[0].strip()
            if first:
                return first[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return "unknown"


# --- Sliding-Window Rate Limiter ---


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[tuple[str, str], deque[float]] = {}
        self._ops = 0

    def check(
        self,
        bucket: str,
        client_key: str,
        limit: int,
        window_seconds: int = 60,
    ) -> tuple[bool, int, int]:
        """Return (allowed, remaining, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - window_seconds
        key = (bucket, client_key)

        with self._lock:
            self._ops += 1
            if self._ops % 500 == 0:
                self._prune(now, window_seconds)

            dq = self._buckets.get(key)
            if dq is None:
                dq = deque()
                self._buckets[key] = dq

            while dq and dq[0] <= cutoff:
                dq.popleft()

            if len(dq) >= limit:
                retry_after = max(1, int(window_seconds - (now - dq[0])) + 1)
                return False, 0, retry_after

            dq.append(now)
            remaining = max(0, limit - len(dq))
            return True, remaining, 0

    def _prune(self, now: float, max_age: int) -> None:
        cutoff = now - max_age
        stale = [k for k, dq in self._buckets.items() if not dq or dq[-1] <= cutoff]
        for k in stale:
            self._buckets.pop(k, None)


# --- Brute-Force Login Lockout Tracker ---


class LoginLockoutTracker:
    def __init__(
        self,
        max_failures: int = 5,
        window_seconds: int = 300,
        lockout_seconds: int = 300,
    ) -> None:
        self._lock = threading.Lock()
        self._max_failures = max_failures
        self._window_seconds = window_seconds
        self._lockout_seconds = lockout_seconds
        self._failures: dict[tuple[str, str], deque[float]] = {}
        self._locked_until: dict[tuple[str, str], float] = {}

    def _key(self, ip: str, email: str) -> tuple[str, str]:
        return (ip[:64], (email or "").strip().lower()[:120])

    def is_locked(self, ip: str, email: str) -> tuple[bool, int]:
        now = time.monotonic()
        key = self._key(ip, email)
        with self._lock:
            until = self._locked_until.get(key)
            if until and until > now:
                return True, max(1, int(until - now) + 1)
            if until:
                self._locked_until.pop(key, None)
                self._failures.pop(key, None)
            return False, 0

    def record_failure(self, ip: str, email: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self._window_seconds
        key = self._key(ip, email)
        with self._lock:
            dq = self._failures.setdefault(key, deque())
            while dq and dq[0] <= cutoff:
                dq.popleft()
            dq.append(now)
            if len(dq) >= self._max_failures:
                until = now + self._lockout_seconds
                self._locked_until[key] = until
                return True, self._lockout_seconds
            return False, 0

    def clear(self, ip: str, email: str) -> None:
        key = self._key(ip, email)
        with self._lock:
            self._failures.pop(key, None)
            self._locked_until.pop(key, None)


rate_limiter = SlidingWindowRateLimiter()
login_lockout = LoginLockoutTracker(
    max_failures=5,
    window_seconds=300,
    lockout_seconds=300,
)

_AUTH_PATHS = {"/api/auth/login", "/api/auth/register"}
_HEAVY_PATHS = {
    "/api/ai/chat",
    "/api/audit/chat",
    "/api/audit/upload",
    "/api/audit/stream",
    "/api/documents/upload",
}
_SENSITIVE_PREFIXES = (
    "/api/auth/",
    "/api/profile",
    "/api/documents",
    "/api/ai/",
    "/api/admin/",
    "/api/audits",
)


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        if request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        if not path.startswith("/api/"):
            return await call_next(request)

        if path in _AUTH_PATHS:
            bucket, limit = "auth", 10
        elif path in _HEAVY_PATHS:
            bucket, limit = "heavy", 25
        else:
            bucket, limit = "general", 120

        client_ip = get_client_ip(request)
        allowed, remaining, retry_after = rate_limiter.check(
            bucket, client_ip, limit=limit, window_seconds=60
        )
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Too many requests. Please wait a moment and try again."
                },
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(limit),
                    "X-RateLimit-Remaining": "0",
                },
            )

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(self)"
        response.headers["X-XSS-Protection"] = "0"
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"

        path = request.url.path
        if path.startswith(_SENSITIVE_PREFIXES):
            response.headers["Cache-Control"] = "no-store, private"
            response.headers["Pragma"] = "no-cache"

        return response
