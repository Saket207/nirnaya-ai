"""New joiners' checklists and buddies, and internal moves to open roles."""

from datetime import date, datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.auth import ADMIN, EVERYONE, HR, audit, require
from backend.database.db import get_db
from backend.database.models import Employee, OnboardingTask, OpenRole, User
from backend.genai.onboarding import generate_skill_analysis_and_roadmap
from backend.genai.policy_qa import get_index, _clean
from backend.routes.risk_routes import _get
from backend.services import active

router = APIRouter(tags=["Onboarding and internal moves"])


def _profile_of(e: Employee) -> dict:
    details = dict(e.profile_details or {})
    skills = [s if isinstance(s, dict) else {"name": s} for s in (e.skills or [])]
    return {**details, "name": e.name, "role": e.role, "department": e.department, "skills": skills}


def _task_out(t: OnboardingTask) -> dict:
    return {"id": t.id, "phase": t.phase, "title": t.title, "policy_code": t.policy_code, "due_on": t.due_on.isoformat() if t.due_on else None,
            "done": bool(t.done), "done_at": t.done_at.isoformat() if t.done_at else None,
            "overdue": (not t.done) and t.due_on is not None and t.due_on < date.today()}


def suggest_buddy(db: Session, e: Employee) -> Optional[Employee]:
    """Same team, at least a year in, Low risk, not a new joiner; the longest-serving such person."""
    q = active(db.query(Employee)).filter(Employee.department == e.department, Employee.id != e.id,
                                          Employee.tenure_months >= 12)
    people = q.all()
    calm = [p for p in people if p.riskLevel == "Low"] or [p for p in people if p.riskLevel == "Medium"]
    return max(calm, key=lambda p: p.tenure_months or 0) if calm else None


class StartBody(BaseModel):
    start_date: Optional[date] = None


@router.post("/onboarding/{employee_id}/start", status_code=201)
def start_onboarding(employee_id: str, body: StartBody = StartBody(), db: Session = Depends(get_db),
                     user: User = Depends(require(*HR))):
    """Turns the 30-60-90 day plan into a dated checklist and picks a buddy."""
    e = _get(db, employee_id)
    if db.query(OnboardingTask).filter(OnboardingTask.employee_id == e.id).first():
        raise HTTPException(409, "This person already has an onboarding checklist.")
    start = body.start_date or date.today()
    plan = generate_skill_analysis_and_roadmap(_profile_of(e))
    pos = 0
    for phase in plan["roadmap"]:
        for item in phase["items"]:
            db.add(OnboardingTask(employee_id=e.id, phase=phase["phase"], title=item["title"],
                                  policy_code=(item.get("policy") or {}).get("policyCode"),
                                  due_on=start + timedelta(days=item["day"]), position=pos))
            pos += 1
    buddy = suggest_buddy(db, e)
    details = dict(e.profile_details or {})
    details["onboarding"] = {"start_date": start.isoformat(),
                             "buddy": {"id": buddy.id, "name": buddy.name, "role": buddy.role} if buddy else None}
    e.profile_details = details
    audit(db, user, "started onboarding", e.name, f"buddy: {buddy.name if buddy else 'none found'}")
    db.commit()
    return checklist(e.id, db, user)


def checklist(employee_id: str, db: Session, user: User) -> dict:
    e = _get(db, employee_id)
    tasks = db.query(OnboardingTask).filter(OnboardingTask.employee_id == employee_id).order_by(OnboardingTask.position).all()
    info = (e.profile_details or {}).get("onboarding") or {}
    done = sum(t.done for t in tasks)
    return {"employee_id": e.id, "name": e.name, "role": e.role, "department": e.department,
            "start_date": info.get("start_date"), "buddy": info.get("buddy"),
            "progress": round(100 * done / len(tasks)) if tasks else 0, "done": done, "total": len(tasks),
            "tasks": [_task_out(t) for t in tasks]}


@router.get("/onboarding/me/checklist")
def my_checklist(db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    if not user.employee_id or not db.query(OnboardingTask).filter(OnboardingTask.employee_id == user.employee_id).first():
        return None
    return checklist(user.employee_id, db, user)


@router.get("/onboarding/{employee_id}/checklist")
def get_checklist(employee_id: str, db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    if user.role == "employee" and user.employee_id != employee_id:
        raise HTTPException(403, "You can only see your own checklist.")
    return checklist(employee_id, db, user)


class TaskUpdate(BaseModel):
    done: bool


@router.patch("/onboarding/tasks/{task_id}")
def tick_task(task_id: str, body: TaskUpdate, db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    t = db.get(OnboardingTask, task_id)
    if not t:
        raise HTTPException(404, "Task not found.")
    if user.role == "employee" and user.employee_id != t.employee_id:
        raise HTTPException(403, "You can only tick your own tasks.")
    t.done = body.done
    t.done_at = datetime.now(timezone.utc).replace(tzinfo=None) if body.done else None
    db.commit()
    return _task_out(t)


@router.get("/onboarding/joiners")
def joiners(db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Everyone with a checklist, with progress, newest first."""
    ids = [r[0] for r in db.query(OnboardingTask.employee_id).distinct().all()]
    out = [checklist(i, db, user) for i in ids if db.get(Employee, i)]
    for o in out:
        o.pop("tasks", None)
    return sorted(out, key=lambda o: o.get("start_date") or "", reverse=True)


# ── Internal moves ────────────────────────────────────────────────────────
class RoleBody(BaseModel):
    title: str = Field(..., min_length=2, max_length=120)
    department: str = Field(..., min_length=2, max_length=80)
    level: int = Field(2, ge=1, le=5)
    skills: List[str] = Field(default_factory=list, max_length=20)
    description: str = Field("", max_length=2000)


def _role_out(r: OpenRole) -> dict:
    return {"id": r.id, "title": r.title, "department": r.department, "level": r.level, "skills": r.skills or [],
            "description": r.description or "", "status": r.status}


def _transfer_policy() -> Optional[dict]:
    for s in get_index().sections:
        if s.file == "code_of_conduct.txt" and s.number == "2.3":
            return {"policyCode": f"{s.doc_id} (Section {s.number})", "quote": [_clean(l) for l in s.lines]}
    return None


def match(e: Employee, r: OpenRole) -> dict:
    have = {(s["name"] if isinstance(s, dict) else str(s)).lower() for s in (e.skills or [])}
    need = r.skills or []
    hit = [s for s in need if s.lower() in have]
    miss = [s for s in need if s.lower() not in have]
    skill_fit = len(hit) / len(need) if need else 0.0
    level_gap = (r.level or 2) - (e.JobLevel or 1)
    level_fit = 1.0 if level_gap in (0, 1) else 0.5 if level_gap == -1 or level_gap == 2 else 0.0
    eligible = (e.tenure_months or 0) >= 9  # policy: 9 months in the current role (we use time in the company)
    return {"role": _role_out(r), "score": round(0.75 * skill_fit + 0.25 * level_fit, 3), "matched": hit, "missing": miss,
            "levelGap": level_gap, "eligibleByTenure": eligible, "sameDepartment": r.department == e.department}


@router.get("/mobility/roles")
def list_roles(db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    return [_role_out(r) for r in db.query(OpenRole).order_by(OpenRole.created_at.desc()).all()]


@router.post("/mobility/roles", status_code=201)
def add_role(body: RoleBody, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    r = OpenRole(**body.model_dump())
    db.add(r)
    audit(db, user, "opened role", r.title, r.department)
    db.commit()
    return _role_out(r)


@router.patch("/mobility/roles/{role_id}")
def close_role(role_id: str, status: str, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    r = db.get(OpenRole, role_id)
    if not r:
        raise HTTPException(404, "Role not found.")
    if status not in ("open", "closed"):
        raise HTTPException(422, "Status must be open or closed.")
    r.status = status
    audit(db, user, f"set role {status}", r.title)
    db.commit()
    return _role_out(r)


@router.get("/mobility/matches/{employee_id}")
def matches_for(employee_id: str, db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    """Open roles ranked for one person by skills (75%) and level fit (25%)."""
    if user.role == "employee" and user.employee_id != employee_id:
        raise HTTPException(403, "You can only see your own matches.")
    e = _get(db, employee_id)
    rows = [match(e, r) for r in db.query(OpenRole).filter(OpenRole.status == "open").all()]
    rows = [m for m in rows if m["matched"]]
    rows.sort(key=lambda m: -m["score"])
    return {"employee_id": e.id, "name": e.name, "matches": rows[:6], "policy": _transfer_policy(),
            "note": "Skill match uses the skills saved on the profile. The transfer rule also needs a rating of 3.0 or higher, "
                    "which Nirnaya does not store, so check it with the manager."}


@router.get("/mobility/candidates/{role_id}")
def candidates_for(role_id: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """People inside the company who fit an open role, best first."""
    r = db.get(OpenRole, role_id)
    if not r:
        raise HTTPException(404, "Role not found.")
    out = []
    for e in active(db.query(Employee)).all():
        m = match(e, r)
        if m["matched"]:
            out.append({"employee_id": e.id, "name": e.name, "role": e.role, "department": e.department,
                        "riskLevel": e.riskLevel, "riskScore": e.riskScore, **{k: m[k] for k in ("score", "matched", "missing", "levelGap", "eligibleByTenure")}})
    out.sort(key=lambda o: -o["score"])
    return {"role": _role_out(r), "candidates": out[:10], "policy": _transfer_policy()}
