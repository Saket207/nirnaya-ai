"""Sign-in and roles.

Passwords are stored as salted PBKDF2-SHA256 hashes. A signed token (HMAC-SHA256)
proves who is calling. Set AUTH_SECRET in the server environment so tokens survive
a restart. Without it, a random secret is made once and kept in .cache/auth_secret
(git-ignored), so local sign-ins also survive a restart.
"""

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from pathlib import Path
from typing import Optional

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from backend.database.db import get_db
from backend.database.models import AuditEntry, User

log = logging.getLogger("nirnaya.auth")

ROLES = ("employee", "hr_staff", "hr_admin")
HR = ("hr_staff", "hr_admin")
ADMIN = ("hr_admin",)
EVERYONE = ROLES

def _local_secret() -> str:
    """A secret made once per machine, so restarting the server does not sign everyone out."""
    path = Path(__file__).resolve().parents[1] / ".cache" / "auth_secret"
    try:
        if path.exists() and len(path.read_text().strip()) >= 32:
            return path.read_text().strip()
        path.parent.mkdir(parents=True, exist_ok=True)
        value = secrets.token_hex(32)
        path.write_text(value)
        return value
    except OSError:
        log.warning("AUTH_SECRET is not set and .cache is not writable: sign-ins will end when the server restarts.")
        return secrets.token_hex(32)


SECRET = os.getenv("AUTH_SECRET") or ""
if not SECRET:
    SECRET = _local_secret()
    log.warning("AUTH_SECRET is not set: using a secret saved in .cache/auth_secret. Set AUTH_SECRET in production.")
TOKEN_HOURS = 12
ITERATIONS = 200_000


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${salt}${digest.hex()}"


def check_password(password: str, stored: str) -> bool:
    try:
        _, rounds, salt, digest = stored.split("$")
        test = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(rounds))
        return hmac.compare_digest(test.hex(), digest)
    except (ValueError, AttributeError):
        return False


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def make_token(user: User) -> str:
    body = _b64(json.dumps({"sub": user.id, "role": user.role, "exp": int(time.time()) + TOKEN_HOURS * 3600}).encode())
    sig = _b64(hmac.new(SECRET.encode(), body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}"


def read_token(token: str) -> Optional[dict]:
    try:
        body, sig = token.split(".")
        good = _b64(hmac.new(SECRET.encode(), body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, good):
            return None
        data = json.loads(_unb64(body))
        return data if data.get("exp", 0) > time.time() else None
    except (ValueError, json.JSONDecodeError):
        return None


def current_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)) -> User:
    token = (authorization or "").removeprefix("Bearer ").strip()
    data = read_token(token) if token else None
    user = db.get(User, data["sub"]) if data else None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in again.", headers={"WWW-Authenticate": "Bearer"})
    return user


def require(*roles: str):
    """Route guard: the caller must be signed in and have one of these roles."""
    def guard(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role can't do this.")
        return user
    return guard


def audit(db: Session, user: Optional[User], action: str, target: str = "", detail: str = "") -> None:
    """Writes who did what. The caller commits."""
    db.add(AuditEntry(actor=user.name if user else "system", role=user.role if user else "", action=action,
                      target=target, detail=detail[:500]))


DEMO_ACCOUNTS = [
    {"email": "admin@nirnaya.demo", "name": "Vikram Malhotra", "role": "hr_admin"},
    {"email": "hr@nirnaya.demo", "name": "Aditi Sharma", "role": "hr_staff"},
    {"email": "employee@nirnaya.demo", "name": "Priya Patel", "role": "employee", "employee_id": "emp-eng-002"},
]


def ensure_demo_accounts(db: Session) -> None:
    """Makes the three demo accounts once. Turn off with DEMO_ACCOUNTS=off; set the password with DEMO_PASSWORD."""
    if os.getenv("DEMO_ACCOUNTS", "on").lower() in ("off", "0", "false", "no"):
        return
    password = os.getenv("DEMO_PASSWORD", "nirnaya-demo")
    for acc in DEMO_ACCOUNTS:
        if not db.query(User).filter(User.email == acc["email"]).first():
            db.add(User(password_hash=hash_password(password), **acc))
    db.commit()
