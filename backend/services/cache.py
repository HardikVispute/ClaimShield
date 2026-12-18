import hashlib
import json
import time
from datetime import datetime, timedelta, timezone
from typing import Any

from services.database import get_conn

IST = timezone(timedelta(hours=5, minutes=30))
MAX_MEM_ENTRIES = 256

# Layer 1: Process-local in-memory TTL cache -> cache_key: (expires_epoch, payload)
_MEM_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}


def make_cache_key(*parts: Any) -> str:
    """Create a deterministic SHA-256 cache key from raw bytes or strings."""
    h = hashlib.sha256()
    for part in parts:
        if isinstance(part, bytes):
            h.update(part)
        else:
            h.update(str(part).encode("utf-8"))
        h.update(b"|")
    return h.hexdigest()


def cache_get(cache_key: str) -> dict[str, Any] | None:
    """Check in-memory TTL cache first, then fall back to persistent SQLite cache."""
    now_epoch = time.time()
    mem_hit = _MEM_CACHE.get(cache_key)
    if mem_hit:
        exp_epoch, payload = mem_hit
        if exp_epoch > now_epoch:
            try:
                with get_conn() as conn:
                    conn.execute(
                        "UPDATE response_cache SET hit_count = hit_count + 1 WHERE cache_key = ?",
                        (cache_key,),
                    )
            except Exception:
                pass
            return payload
        _MEM_CACHE.pop(cache_key, None)

    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload_json, expires_at FROM response_cache WHERE cache_key = ?",
            (cache_key,),
        ).fetchone()
        if not row:
            return None
        try:
            exp_dt = datetime.fromisoformat(row["expires_at"])
            if exp_dt < datetime.now(IST):
                conn.execute("DELETE FROM response_cache WHERE cache_key = ?", (cache_key,))
                return None
            payload = json.loads(row["payload_json"])
            conn.execute(
                "UPDATE response_cache SET hit_count = hit_count + 1 WHERE cache_key = ?",
                (cache_key,),
            )
            _mem_put(cache_key, payload, exp_dt.timestamp())
            return payload
        except Exception:
            return None


def _mem_put(cache_key: str, payload: dict[str, Any], exp_epoch: float) -> None:
    if len(_MEM_CACHE) >= MAX_MEM_ENTRIES:
        oldest_key = next(iter(_MEM_CACHE))
        _MEM_CACHE.pop(oldest_key, None)
    _MEM_CACHE[cache_key] = (exp_epoch, payload)


def cache_set(
    cache_key: str,
    cache_type: str,
    payload: dict[str, Any],
    ttl_seconds: int = 86400,
) -> None:
    """Store payload in both in-memory cache and persistent SQLite response_cache."""
    now = datetime.now(IST)
    expires = now + timedelta(seconds=ttl_seconds)
    _mem_put(cache_key, payload, expires.timestamp())

    with get_conn() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO response_cache (
                cache_key, cache_type, payload_json, hit_count, created_at, expires_at
            ) VALUES (?, ?, ?, COALESCE((SELECT hit_count FROM response_cache WHERE cache_key = ?), 0), ?, ?)
            """,
            (
                cache_key,
                cache_type,
                json.dumps(payload, ensure_ascii=False),
                cache_key,
                now.isoformat(),
                expires.isoformat(),
            ),
        )


def cache_stats() -> dict[str, int]:
    """Return total cached entries and cumulative cache hits from SQLite."""
    with get_conn() as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS entries, COALESCE(SUM(hit_count), 0) AS hits FROM response_cache"
        ).fetchone()
        return {
            "entries": int(row["entries"]) if row else 0,
            "hits": int(row["hits"]) if row else 0,
            "memory_entries": len(_MEM_CACHE),
        }


def cache_clear_memory() -> int:
    """Clear process-local TTL cache and return evicted entry count."""
    count = len(_MEM_CACHE)
    _MEM_CACHE.clear()
    return count
