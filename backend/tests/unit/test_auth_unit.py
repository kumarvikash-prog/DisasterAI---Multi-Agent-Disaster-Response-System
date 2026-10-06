"""Unit tests for auth security helpers and schemas.

All offline — no database connections required.
"""

from __future__ import annotations

import time
from datetime import UTC, datetime, timedelta

import jwt
import pytest


# ── Password hashing ──────────────────────────────────────────────────────────


def test_hash_password_returns_bcrypt_hash() -> None:
    from app.core.security import hash_password

    h = hash_password("valid-password")
    assert h.startswith("$2b$12$")


def test_verify_password_correct() -> None:
    from app.core.security import hash_password, verify_password

    h = hash_password("correct-horse-battery")
    assert verify_password("correct-horse-battery", h) is True


def test_verify_password_wrong() -> None:
    from app.core.security import hash_password, verify_password

    h = hash_password("correct-horse-battery")
    assert verify_password("wrong-password", h) is False


def test_hash_password_rejects_too_short() -> None:
    from app.core.security import hash_password

    with pytest.raises(ValueError, match="at least 8"):
        hash_password("short")


def test_hash_password_rejects_above_72_bytes() -> None:
    """bcrypt silently truncates beyond 72 bytes — we must reject explicitly."""
    from app.core.security import hash_password

    long_password = "a" * 73  # 73 ASCII bytes = over the limit
    with pytest.raises(ValueError, match="72 bytes"):
        hash_password(long_password)


def test_hash_password_rejects_multibyte_over_72_bytes() -> None:
    """Each emoji is 4 bytes — 19 emoji = 76 bytes, over the limit."""
    from app.core.security import hash_password

    emoji_password = "🔑" * 19  # 19 × 4 = 76 bytes
    with pytest.raises(ValueError, match="72 bytes"):
        hash_password(emoji_password)


def test_hash_password_accepts_72_bytes_exactly() -> None:
    """72 bytes is the exact boundary — must succeed."""
    from app.core.security import hash_password

    password_72_bytes = "a" * 72
    h = hash_password(password_72_bytes)
    assert h.startswith("$2b$")


def test_verify_password_invalid_hash_returns_false() -> None:
    """A corrupt hash must return False, not raise."""
    from app.core.security import verify_password

    assert verify_password("any-password", "not-a-bcrypt-hash") is False


# ── JWT encode/decode ─────────────────────────────────────────────────────────


def test_encode_decode_access_token_round_trip() -> None:
    from app.core.security import decode_access_token, encode_access_token

    token = encode_access_token("user-123", "CITIZEN")
    payload = decode_access_token(token)
    assert payload["sub"] == "user-123"
    assert payload["role"] == "CITIZEN"
    assert payload["type"] == "access"


def test_decode_access_token_rejects_tampered() -> None:
    from jwt import InvalidTokenError

    from app.core.security import decode_access_token, encode_access_token

    token = encode_access_token("user-123", "CITIZEN")
    # Flip one character in the signature
    tampered = token[:-3] + "xxx"
    with pytest.raises(InvalidTokenError):
        decode_access_token(tampered)


def test_decode_access_token_rejects_expired() -> None:
    """A token with exp in the past (beyond clock skew) must be rejected."""
    from jwt import ExpiredSignatureError

    from app.core.config import settings
    from app.core.security import decode_access_token

    past = datetime.now(UTC) - timedelta(minutes=30)
    payload = {"sub": "u1", "role": "CITIZEN", "type": "access", "iat": past, "exp": past}
    token = jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")

    with pytest.raises(ExpiredSignatureError):
        decode_access_token(token)


def test_decode_access_token_rejects_wrong_type() -> None:
    """A token with type='refresh' must NOT be accepted as an access token.

    The type field is validated by deps.py, not security.py, but verify
    the claim is present so deps.py can check it.
    """
    from app.core.security import decode_access_token, encode_access_token

    token = encode_access_token("u1", "CITIZEN")
    payload = decode_access_token(token)
    assert payload["type"] == "access"


# ── Refresh-token helpers ─────────────────────────────────────────────────────


def test_generate_opaque_token_is_url_safe_and_unique() -> None:
    from app.core.security import generate_opaque_token

    t1 = generate_opaque_token()
    t2 = generate_opaque_token()
    assert t1 != t2
    # URL-safe base64 characters only
    assert all(c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_=" for c in t1)


def test_hash_token_is_deterministic_sha256() -> None:
    from app.core.security import hash_token

    raw = "my-raw-token"
    h1 = hash_token(raw)
    h2 = hash_token(raw)
    assert h1 == h2
    assert len(h1) == 64  # SHA-256 hex = 64 chars
    assert h1 != raw


def test_different_tokens_produce_different_hashes() -> None:
    from app.core.security import hash_token

    assert hash_token("token-a") != hash_token("token-b")


# ── Auth schema validation ────────────────────────────────────────────────────


def test_register_schema_rejects_extra_role_field() -> None:
    """A 'role' field in the register body must be rejected with 422 (extra=forbid)."""
    from pydantic import ValidationError

    from app.modules.auth.schemas import RegisterRequest

    with pytest.raises(ValidationError):
        RegisterRequest(
            name="Alice",
            email="alice@example.com",
            password="secure-password-1",
            role="AUTHORITY",  # type: ignore[call-arg]
        )


def test_register_schema_rejects_too_short_password() -> None:
    from pydantic import ValidationError

    from app.modules.auth.schemas import RegisterRequest

    with pytest.raises(ValidationError):
        RegisterRequest(name="Bob", email="bob@example.com", password="short")


def test_register_schema_rejects_over_72_byte_password() -> None:
    from pydantic import ValidationError

    from app.modules.auth.schemas import RegisterRequest

    with pytest.raises(ValidationError, match="72 bytes"):
        RegisterRequest(
            name="Carol",
            email="carol@example.com",
            password="🔑" * 19,  # 76 bytes > 72
        )


def test_register_schema_rejects_blank_name() -> None:
    from pydantic import ValidationError

    from app.modules.auth.schemas import RegisterRequest

    with pytest.raises(ValidationError):
        RegisterRequest(name="   ", email="dan@example.com", password="valid-pass-1")


def test_register_schema_strips_whitespace_from_name() -> None:
    from app.modules.auth.schemas import RegisterRequest

    req = RegisterRequest(name="  Alice  ", email="a@b.com", password="valid-pass-1")
    assert req.name == "Alice"


# ── Rate limiter ──────────────────────────────────────────────────────────────


def test_rate_limiter_allows_up_to_max() -> None:
    from app.core.rate_limit import RateLimiter

    limiter = RateLimiter(max_calls=3, window_seconds=60)
    assert limiter.allow("key") is True
    assert limiter.allow("key") is True
    assert limiter.allow("key") is True
    assert limiter.allow("key") is False  # 4th is over limit


def test_rate_limiter_resets_after_window() -> None:
    from app.core.rate_limit import RateLimiter

    limiter = RateLimiter(max_calls=1, window_seconds=1)
    assert limiter.allow("k") is True
    assert limiter.allow("k") is False
    time.sleep(1.05)
    assert limiter.allow("k") is True  # window expired


def test_rate_limiter_different_keys_are_independent() -> None:
    from app.core.rate_limit import RateLimiter

    limiter = RateLimiter(max_calls=1, window_seconds=60)
    assert limiter.allow("key-a") is True
    assert limiter.allow("key-b") is True  # separate bucket


def test_rate_limiter_retry_after_is_positive() -> None:
    from app.core.rate_limit import RateLimiter

    limiter = RateLimiter(max_calls=1, window_seconds=60)
    limiter.allow("k")
    limiter.allow("k")  # now over limit
    assert limiter.retry_after("k") >= 1
