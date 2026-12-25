from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.auth import ADMIN, DEMO_ACCOUNTS, ROLES, audit, check_password, current_user, hash_password, make_token, require
from backend.database.db import get_db
from backend.database.models import Employee, User

router = APIRouter(prefix="/auth", tags=["Sign-in"])


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=1, max_length=200)


class NewUser(BaseModel):
    email: str = Field(..., min_length=3, max_length=200, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    name: str = Field(..., min_length=1, max_length=120)
    role: str
    password: str = Field(..., min_length=8, max_length=200)
    employee_id: Optional[str] = None


def public(user: User) -> dict:
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role, "employee_id": user.employee_id}


@router.post("/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.strip().lower()).first()
    if not user or not check_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password.")
    audit(db, user, "signed in")
    db.commit()
    return {"token": make_token(user), "user": public(user)}


@router.get("/me")
def me(user: User = Depends(current_user)):
    return public(user)


@router.get("/demo-accounts")
def demo_accounts(db: Session = Depends(get_db)):
    """Lists the demo accounts that exist, so the sign-in page can offer them.

    The password is shared only while it is still the public default. Once DEMO_PASSWORD is set,
    it is never sent."""
    import os
    shared = None if os.getenv("DEMO_PASSWORD") else "nirnaya-demo"
    have = {u.email for u in db.query(User).filter(User.email.in_([a["email"] for a in DEMO_ACCOUNTS])).all()}
    return [{"email": a["email"], "name": a["name"], "role": a["role"], "password": shared}
            for a in DEMO_ACCOUNTS if a["email"] in have]


@router.get("/users")
def list_users(db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    return [public(u) for u in db.query(User).order_by(User.created_at).all()]


@router.post("/users", status_code=201)
def create_user(body: NewUser, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    if body.role not in ROLES:
        raise HTTPException(422, f"Role must be one of {', '.join(ROLES)}.")
    email = body.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "An account with this email already exists.")
    if body.employee_id and not db.get(Employee, body.employee_id):
        raise HTTPException(404, "No employee with that id.")
    new = User(email=email, name=body.name.strip(), role=body.role, password_hash=hash_password(body.password),
               employee_id=body.employee_id)
    db.add(new)
    audit(db, user, "created account", email, body.role)
    db.commit()
    return public(new)
