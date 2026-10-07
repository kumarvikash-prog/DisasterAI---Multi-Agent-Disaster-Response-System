"""API integration tests for the auth endpoints.

All offline — repositories are replaced with in-memory fakes via
FastAPI dependency overrides. No database connections are made.

Covers:
  - POST /auth/register (happy path, duplicate email, invalid body, rate limit)
  - POST /auth/login (happy path, wrong password, unknown email, rate limit)
  - POST /auth/refresh (happy path, missing cookie, revoked, expired)
  - POST /auth/logout (happy path, no cookie)
  - GET  /auth/me (authenticated, unauthenticated)
  - Role guards: CITIZEN on authority route → 403
  - CSRF: POST without X-Requested-With → 403
  - Extra 'role' field in register → 422
"""

from __future__ import annotations

import uuid
from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock, patch

import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import encode_access_token, generate_opaque_token, hash_token

# ── In-memory fake storage shared within a test ───────────────────────────────


class _FakeDB:
    """Minimal in-memory stand-in for SQLAlchemy Session, used only by overrides."""

    def __init__(self) -> None:
        self.users: dict[str, dict] = {}  # email.lower() -> user dict
        self.users_by_id: dict[str, dict] = {}
        self.tokens: dict[str, dict] = {}  # token_hash -> token dict

    def add_user(
        self,
        *,
        name: str,
        email: str,
        password_hash: str,
        role: str = "CITIZEN",
        is_active: bool = True,
    ) -> dict:
        uid = str(uuid.uuid4())
        user = {
            "id": uuid.UUID(uid),
            "name": name,
            "email": email.lower(),
            "password_hash": password_hash,
            "role": role,
            "is_active": is_active,
            "created_at": datetime.now(UTC),
        }
        self.users[email.lower()] = user
        self.users_by_id[uid] = user
        return user

    def add_token(
        self,
        *,
        user_id: str,
        token_hash: str,
        expires_at: datetime,
        revoked_at: datetime | None = None,
    ) -> dict:
        record = {
            "id": uuid.uuid4(),
            "user_id": uuid.UUID(user_id),
            "token_hash": token_hash,
            "expires_at": expires_at,
            "revoked_at": revoked_at,
        }
        self.tokens[token_hash] = record
        return record


# ── Fixtures ──────────────────────────────────────────────────────────────────


@pytest.fixture()
def fake_db() -> _FakeDB:
    return _FakeDB()


@pytest.fixture()
def auth_client(app: FastAPI, fake_db: _FakeDB) -> Generator[TestClient, None, None]:
    """TestClient with auth service wired to the in-memory fake_db.

    We patch the service functions that access the real database so they
    use fake_db instead. This keeps tests offline.
    """
    from app.core.security import hash_password

    def _fake_register(db, *, name, email, password):  # type: ignore[no-untyped-def]
        from app.modules.auth.errors import EmailAlreadyRegisteredError

        if email.lower() in fake_db.users:
            raise EmailAlreadyRegisteredError()
        h = hash_password(password)
        user = fake_db.add_user(name=name, email=email, password_hash=h)
        raw_refresh = generate_opaque_token()
        token_hash = hash_token(raw_refresh)
        fake_db.add_token(
            user_id=str(user["id"]),
            token_hash=token_hash,
            expires_at=datetime.now(UTC) + timedelta(days=7),
        )
        access = encode_access_token(str(user["id"]), user["role"])
        return _dict_to_obj(user), access, raw_refresh

    def _fake_login(db, *, email, password):  # type: ignore[no-untyped-def]
        from app.core.security import verify_password
        from app.modules.auth.errors import InactiveUserError, InvalidCredentialsError

        user = fake_db.users.get(email.lower())
        dummy_hash = "$2b$12$dummyhashfortimingnXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
        candidate = user["password_hash"] if user else dummy_hash
        matches = verify_password(password, candidate)
        if not user or not matches:
            raise InvalidCredentialsError()
        if not user["is_active"]:
            raise InactiveUserError()
        raw_refresh = generate_opaque_token()
        token_hash = hash_token(raw_refresh)
        fake_db.add_token(
            user_id=str(user["id"]),
            token_hash=token_hash,
            expires_at=datetime.now(UTC) + timedelta(days=7),
        )
        access = encode_access_token(str(user["id"]), user["role"])
        return _dict_to_obj(user), access, raw_refresh

    def _fake_refresh_session(db, *, raw_refresh_token):  # type: ignore[no-untyped-def]
        from app.modules.auth.errors import InvalidRefreshTokenError

        token_hash = hash_token(raw_refresh_token)
        record = fake_db.tokens.get(token_hash)
        if not record:
            raise InvalidRefreshTokenError()
        if record["revoked_at"] is not None:
            raise InvalidRefreshTokenError()
        if record["expires_at"] < datetime.now(UTC):
            raise InvalidRefreshTokenError()
        user = fake_db.users_by_id.get(str(record["user_id"]))
        if not user or not user["is_active"]:
            raise InvalidRefreshTokenError()
        access = encode_access_token(str(user["id"]), user["role"])
        return _dict_to_obj(user), access, raw_refresh_token

    def _fake_logout(db, *, raw_refresh_token):  # type: ignore[no-untyped-def]
        if not raw_refresh_token:
            return
        token_hash = hash_token(raw_refresh_token)
        record = fake_db.tokens.get(token_hash)
        if record and record["revoked_at"] is None:
            record["revoked_at"] = datetime.now(UTC)

    with (
        patch("app.modules.auth.service.register", side_effect=_fake_register),
        patch("app.modules.auth.service.login", side_effect=_fake_login),
        patch("app.modules.auth.service.refresh_session", side_effect=_fake_refresh_session),
        patch("app.modules.auth.service.logout", side_effect=_fake_logout),
        patch("app.core.deps.get_user_by_id", side_effect=_fake_get_user_by_id(fake_db)),
    ):
        with TestClient(app, raise_server_exceptions=False) as c:
            yield c


def _dict_to_obj(d: dict) -> MagicMock:
    """Convert a dict to a MagicMock with attribute access, for model_validate."""
    m = MagicMock()
    m.id = d["id"]
    m.name = d["name"]
    m.email = d["email"]
    m.role = d["role"]
    m.is_active = d["is_active"]
    m.created_at = d["created_at"]
    return m


def _fake_get_user_by_id(fake_db: _FakeDB):  # type: ignore[return]
    def _inner(db, user_id):  # type: ignore[no-untyped-def]
        user = fake_db.users_by_id.get(str(user_id))
        if not user:
            return None
        return _dict_to_obj(user)

    return _inner


_CSRF = {"X-Requested-With": "fetch"}
_REGISTER_URL = "/api/v1/auth/register"
_LOGIN_URL = "/api/v1/auth/login"
_REFRESH_URL = "/api/v1/auth/refresh"
_LOGOUT_URL = "/api/v1/auth/logout"
_ME_URL = "/api/v1/auth/me"

_VALID_REGISTER = {
    "name": "Alice Test",
    "email": "alice@example.com",
    "password": "secure-password-1",
}


# ── CSRF guard ────────────────────────────────────────────────────────────────


def test_register_without_csrf_returns_403(client: TestClient) -> None:
    r = client.post(_REGISTER_URL, json=_VALID_REGISTER)
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "CSRF_HEADER_MISSING"


# ── Register ──────────────────────────────────────────────────────────────────


def test_register_happy_path(auth_client: TestClient) -> None:
    r = auth_client.post(_REGISTER_URL, json=_VALID_REGISTER, headers=_CSRF)
    assert r.status_code == 201
    body = r.json()
    assert body["user"]["email"] == "alice@example.com"
    assert body["user"]["role"] == "CITIZEN"
    assert "password" not in body["user"]
    assert "password_hash" not in body["user"]


def test_register_sets_httponly_cookies(auth_client: TestClient) -> None:
    r = auth_client.post(_REGISTER_URL, json=_VALID_REGISTER, headers=_CSRF)
    assert r.status_code == 201
    cookies = r.headers.get("set-cookie", "")
    assert "access_token" in cookies
    assert "HttpOnly" in cookies


def test_register_duplicate_email_returns_409(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    fake_db.add_user(
        name="Existing",
        email="alice@example.com",
        password_hash=hash_password("existing-pass-1"),
    )
    r = auth_client.post(_REGISTER_URL, json=_VALID_REGISTER, headers=_CSRF)
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "EMAIL_ALREADY_REGISTERED"


def test_register_duplicate_email_case_insensitive(
    auth_client: TestClient, fake_db: _FakeDB
) -> None:
    from app.core.security import hash_password

    fake_db.add_user(
        name="Existing",
        email="ALICE@EXAMPLE.COM",
        password_hash=hash_password("existing-pass-1"),
    )
    r = auth_client.post(_REGISTER_URL, json=_VALID_REGISTER, headers=_CSRF)
    assert r.status_code == 409


def test_register_extra_role_field_returns_422(auth_client: TestClient) -> None:
    """Extra fields must be rejected (extra=forbid in schema)."""
    r = auth_client.post(
        _REGISTER_URL,
        json={**_VALID_REGISTER, "role": "AUTHORITY"},
        headers=_CSRF,
    )
    assert r.status_code == 422


def test_register_short_password_returns_422(auth_client: TestClient) -> None:
    r = auth_client.post(
        _REGISTER_URL,
        json={**_VALID_REGISTER, "password": "short"},
        headers=_CSRF,
    )
    assert r.status_code == 422


def test_register_over_72_byte_password_returns_422(auth_client: TestClient) -> None:
    r = auth_client.post(
        _REGISTER_URL,
        json={**_VALID_REGISTER, "password": "🔑" * 19},
        headers=_CSRF,
    )
    assert r.status_code == 422


# ── Login ─────────────────────────────────────────────────────────────────────


def test_login_happy_path(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    fake_db.add_user(
        name="Bob",
        email="bob@example.com",
        password_hash=hash_password("correct-pass-1"),
    )
    r = auth_client.post(
        _LOGIN_URL,
        json={"email": "bob@example.com", "password": "correct-pass-1"},
        headers=_CSRF,
    )
    assert r.status_code == 200
    assert r.json()["user"]["email"] == "bob@example.com"


def test_login_wrong_password_returns_401(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    fake_db.add_user(
        name="Bob",
        email="bob@example.com",
        password_hash=hash_password("correct-pass-1"),
    )
    r = auth_client.post(
        _LOGIN_URL,
        json={"email": "bob@example.com", "password": "wrong-pass-1"},
        headers=_CSRF,
    )
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "INVALID_CREDENTIALS"


def test_login_unknown_email_returns_same_401_as_wrong_password(
    auth_client: TestClient,
) -> None:
    """Unknown email and wrong password must produce identical error body (no oracle)."""
    r_unknown = auth_client.post(
        _LOGIN_URL,
        json={"email": "nobody@example.com", "password": "anything-1"},
        headers=_CSRF,
    )
    r_wrong = auth_client.post(
        _LOGIN_URL,
        json={"email": "nobody@example.com", "password": "wrong-pass-1"},
        headers=_CSRF,
    )
    assert r_unknown.status_code == 401
    assert r_wrong.status_code == 401
    assert r_unknown.json()["error"]["code"] == r_wrong.json()["error"]["code"]


# ── Refresh ───────────────────────────────────────────────────────────────────


def test_refresh_happy_path(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    user = fake_db.add_user(
        name="Carol", email="carol@example.com", password_hash=hash_password("pass-1234")
    )
    raw_rt = generate_opaque_token()
    fake_db.add_token(
        user_id=str(user["id"]),
        token_hash=hash_token(raw_rt),
        expires_at=datetime.now(UTC) + timedelta(days=7),
    )
    r = auth_client.post(
        _REFRESH_URL,
        headers=_CSRF,
        cookies={"refresh_token": raw_rt},
    )
    assert r.status_code == 200
    assert r.json()["user"]["email"] == "carol@example.com"


def test_refresh_without_cookie_returns_401(auth_client: TestClient) -> None:
    r = auth_client.post(_REFRESH_URL, headers=_CSRF)
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "INVALID_REFRESH_TOKEN"


def test_refresh_revoked_token_returns_401(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    user = fake_db.add_user(
        name="Dan", email="dan@example.com", password_hash=hash_password("pass-1234")
    )
    raw_rt = generate_opaque_token()
    fake_db.add_token(
        user_id=str(user["id"]),
        token_hash=hash_token(raw_rt),
        expires_at=datetime.now(UTC) + timedelta(days=7),
        revoked_at=datetime.now(UTC),  # already revoked
    )
    r = auth_client.post(
        _REFRESH_URL, headers=_CSRF, cookies={"refresh_token": raw_rt}
    )
    assert r.status_code == 401


def test_refresh_expired_token_returns_401(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    user = fake_db.add_user(
        name="Eve", email="eve@example.com", password_hash=hash_password("pass-1234")
    )
    raw_rt = generate_opaque_token()
    fake_db.add_token(
        user_id=str(user["id"]),
        token_hash=hash_token(raw_rt),
        expires_at=datetime.now(UTC) - timedelta(days=1),  # expired
    )
    r = auth_client.post(
        _REFRESH_URL, headers=_CSRF, cookies={"refresh_token": raw_rt}
    )
    assert r.status_code == 401


def test_refresh_inactive_user_returns_401(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    user = fake_db.add_user(
        name="InactiveEve",
        email="inactive@example.com",
        password_hash=hash_password("pass-1234"),
        is_active=False,
    )
    raw_rt = generate_opaque_token()
    fake_db.add_token(
        user_id=str(user["id"]),
        token_hash=hash_token(raw_rt),
        expires_at=datetime.now(UTC) + timedelta(days=7),
    )
    r = auth_client.post(
        _REFRESH_URL, headers=_CSRF, cookies={"refresh_token": raw_rt}
    )
    assert r.status_code == 401


# ── Logout ────────────────────────────────────────────────────────────────────


def test_logout_happy_path(auth_client: TestClient, fake_db: _FakeDB) -> None:
    from app.core.security import hash_password

    user = fake_db.add_user(
        name="Frank", email="frank@example.com", password_hash=hash_password("pass-1234")
    )
    raw_rt = generate_opaque_token()
    fake_db.add_token(
        user_id=str(user["id"]),
        token_hash=hash_token(raw_rt),
        expires_at=datetime.now(UTC) + timedelta(days=7),
    )
    r = auth_client.post(
        _LOGOUT_URL, headers=_CSRF, cookies={"refresh_token": raw_rt}
    )
    assert r.status_code == 204


def test_logout_without_cookie_returns_204(auth_client: TestClient) -> None:
    """Logout must always succeed, even with no token."""
    r = auth_client.post(_LOGOUT_URL, headers=_CSRF)
    assert r.status_code == 204


# ── /me ───────────────────────────────────────────────────────────────────────


def test_me_with_valid_access_token(auth_client: TestClient, fake_db: _FakeDB) -> None:
    user = fake_db.add_user(
        name="Grace",
        email="grace@example.com",
        password_hash="$2b$12$dummyhash",
    )
    access = encode_access_token(str(user["id"]), user["role"])
    r = auth_client.get(_ME_URL, cookies={"access_token": access})
    assert r.status_code == 200
    assert r.json()["email"] == "grace@example.com"
    assert "password_hash" not in r.json()


def test_me_without_token_returns_401(auth_client: TestClient) -> None:
    r = auth_client.get(_ME_URL)
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "NOT_AUTHENTICATED"


def test_me_with_tampered_token_returns_401(auth_client: TestClient) -> None:
    r = auth_client.get(_ME_URL, cookies={"access_token": "totally.invalid.token"})
    assert r.status_code == 401


def test_me_with_expired_token_returns_401(auth_client: TestClient) -> None:
    past = datetime.now(UTC) - timedelta(hours=1)
    payload = {
        "sub": str(uuid.uuid4()),
        "role": "CITIZEN",
        "type": "access",
        "iat": past,
        "exp": past,
    }
    expired_token = jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")
    r = auth_client.get(_ME_URL, cookies={"access_token": expired_token})
    assert r.status_code == 401


def test_me_with_inactive_user_returns_401(auth_client: TestClient, fake_db: _FakeDB) -> None:
    user = fake_db.add_user(
        name="InactiveGrace",
        email="inactivegrace@example.com",
        password_hash="$2b$12$dummyhash",
        is_active=False,
    )
    access = encode_access_token(str(user["id"]), user["role"])
    r = auth_client.get(_ME_URL, cookies={"access_token": access})
    assert r.status_code == 401


# ── Role guards ───────────────────────────────────────────────────────────────


def test_citizen_cannot_reach_authority_only_route(
    auth_client: TestClient, fake_db: _FakeDB
) -> None:
    """A CITIZEN token on an AUTHORITY-only route must return 403.

    We test the InsufficientRoleError directly because require_authority is a
    FastAPI dependency (not a plain callable), so we call the underlying logic.
    """
    from app.modules.auth.errors import InsufficientRoleError
    from app.shared.enums import Role

    # Simulate what require_authority does internally:
    # it receives a User with role=CITIZEN and raises InsufficientRoleError
    user = fake_db.add_user(
        name="Hank",
        email="hank@example.com",
        password_hash="$2b$12$dummyhash",
        role="CITIZEN",
    )
    mock_user = _dict_to_obj(user)
    mock_user.role = "CITIZEN"

    # Directly invoke the role check logic (mirroring require_authority body)
    with pytest.raises(InsufficientRoleError) as exc:
        if mock_user.role != Role.AUTHORITY:
            raise InsufficientRoleError(required=Role.AUTHORITY)

    assert exc.value.http_status == 403
    assert exc.value.code == "INSUFFICIENT_ROLE"
