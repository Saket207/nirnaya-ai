"""Acting on risk and learning from it: history, actions, check-ins, pulse survey, exits, audit log."""

from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.auth import ADMIN, EVERYONE, HR, audit, require
from backend.database.db import get_db
from backend.database.models import (AuditEntry, CheckIn, Employee, ExitRecord, PulseResponse, RetentionAction,
                                     RiskSnapshot, User)
from backend.genai.mitigation import build_plan
from backend.routes.risk_routes import _get, facts_of, rescore
from backend.services import active, record_snapshot

router = APIRouter(tags=["People care"])

MIN_GROUP = 3  # pulse results show only for groups this big, so nobody can be singled out
EXIT_REASONS = ["Better pay elsewhere", "Career growth", "Workload or burnout", "Manager or team", "Relocation",
                "Personal or family", "Retired", "Let go", "Other"]


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _iso(d):
    return d.isoformat() if d else None


# ── Risk history ──────────────────────────────────────────────────────────
@router.get("/employees/{employee_id}/history")
def history(employee_id: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    _get(db, employee_id)
    snaps = (db.query(RiskSnapshot).filter(RiskSnapshot.employee_id == employee_id)
             .order_by(RiskSnapshot.at, RiskSnapshot.id).all())
    return [{"at": _iso(s.at), "score": s.score, "level": s.level, "reason": s.reason, "source": s.source} for s in snaps]


@router.get("/teams/history")
def company_history(days: int = 180, department: Optional[str] = None, db: Session = Depends(get_db),
                    user: User = Depends(require(*HR))):
    """Average risk per week: each person counts with their latest score as of that week."""
    days = max(14, min(days, 730))
    q = active(db.query(Employee))
    if department:
        q = q.filter(Employee.department.ilike(department))
    ids = [e.id for e in q.all()]
    if not ids:
        return {"points": [], "sample": False}
    snaps = (db.query(RiskSnapshot).filter(RiskSnapshot.employee_id.in_(ids))
             .order_by(RiskSnapshot.at, RiskSnapshot.id).all())
    by_person = defaultdict(list)
    for s in snaps:
        by_person[s.employee_id].append(s)
    end = _now()
    points = []
    for week in range(days // 7, -1, -1):
        t = end - timedelta(days=7 * week)
        latest = []
        for pid, rows in by_person.items():
            before = [r for r in rows if r.at <= t]
            if before:
                latest.append(before[-1])
        if latest:
            points.append({"at": t.date().isoformat(), "people": len(latest),
                           "averageRisk": round(sum(r.score for r in latest) / len(latest), 3),
                           "high": sum(r.level == "High" for r in latest)})
    return {"points": points, "sample": any(s.source == "sample" for s in snaps)}


@router.get("/employees/{employee_id}/timeline")
def timeline(employee_id: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Everything that happened for one person, newest first. Only real records, nothing made up."""
    _get(db, employee_id)
    items = []
    for s in db.query(RiskSnapshot).filter(RiskSnapshot.employee_id == employee_id).all():
        items.append({"at": _iso(s.at), "kind": "score", "title": f"Risk {round(s.score * 100)}% ({s.level})",
                      "detail": s.reason, "sample": s.source == "sample"})
    for c in db.query(CheckIn).filter(CheckIn.employee_id == employee_id).all():
        items.append({"at": _iso(c.at), "kind": "check-in", "title": f"Check-in by {c.author}", "detail": c.note, "sample": False})
    for p in db.query(PulseResponse).filter(PulseResponse.employee_id == employee_id).all():
        items.append({"at": _iso(p.at), "kind": "pulse", "title": "Answered the pulse survey",
                      "detail": f"Engagement {p.engagement}/4, balance {p.work_life_balance}/4, "
                                f"environment {p.environment}/4, involvement {p.involvement}/4", "sample": p.sample})
    for a in db.query(RetentionAction).filter(RetentionAction.employee_id == employee_id).all():
        items.append({"at": _iso(a.updated_at or a.created_at), "kind": "action", "title": f"Action {a.status}: {a.title}",
                      "detail": a.note or "", "sample": False})
    items.sort(key=lambda i: i["at"] or "", reverse=True)
    return items


# ── Action tracker ────────────────────────────────────────────────────────
class ActionFromPlan(BaseModel):
    action_id: str


class CustomAction(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    owner: str = Field("Direct manager", max_length=80)
    due_on: Optional[date] = None


class ActionUpdate(BaseModel):
    status: Optional[Literal["open", "done", "skipped"]] = None
    note: Optional[str] = Field(None, max_length=2000)
    owner: Optional[str] = Field(None, max_length=80)
    due_on: Optional[date] = None


def _action_out(a: RetentionAction, names: dict | None = None) -> dict:
    overdue = a.status == "open" and a.due_on is not None and a.due_on < date.today()
    return {"id": a.id, "employee_id": a.employee_id, "employee": (names or {}).get(a.employee_id), "action_key": a.action_key,
            "title": a.title, "owner": a.owner, "due_on": _iso(a.due_on), "status": a.status, "note": a.note or "",
            "risk_before": a.risk_before, "risk_expected": a.risk_expected, "policy_code": a.policy_code,
            "created_by": a.created_by, "created_at": _iso(a.created_at), "updated_at": _iso(a.updated_at), "overdue": overdue}


@router.get("/employees/{employee_id}/actions")
def list_actions(employee_id: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    _get(db, employee_id)
    rows = db.query(RetentionAction).filter(RetentionAction.employee_id == employee_id).order_by(RetentionAction.created_at).all()
    return [_action_out(a) for a in rows]


@router.post("/employees/{employee_id}/actions", status_code=201)
def add_action(employee_id: str, body: ActionFromPlan | CustomAction, db: Session = Depends(get_db),
               user: User = Depends(require(*HR))):
    e = _get(db, employee_id)
    if isinstance(body, ActionFromPlan):
        plan = build_plan(facts_of(e))
        step = next((a for a in plan["actions"] if a["id"] == body.action_id), None)
        if not step:
            raise HTTPException(404, "That step is not in this person's current plan.")
        if db.query(RetentionAction).filter(RetentionAction.employee_id == e.id, RetentionAction.action_key == step["id"],
                                            RetentionAction.status == "open").first():
            raise HTTPException(409, "This step is already being tracked.")
        a = RetentionAction(employee_id=e.id, action_key=step["id"], title=step["title"], owner=step["owner"],
                            due_on=date.today() + timedelta(days=step["dueInDays"]), risk_before=e.riskScore,
                            risk_expected=step["riskAfter"], policy_code=(step.get("policy") or {}).get("policyCode"),
                            created_by=user.name)
    else:
        a = RetentionAction(employee_id=e.id, action_key="custom", title=body.title.strip(), owner=body.owner.strip(),
                            due_on=body.due_on, risk_before=e.riskScore, created_by=user.name)
    db.add(a)
    audit(db, user, "added action", e.name, a.title)
    db.commit()
    return _action_out(a)


@router.patch("/actions/{action_id}")
def update_action(action_id: str, body: ActionUpdate, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    a = db.get(RetentionAction, action_id)
    if not a:
        raise HTTPException(404, "Action not found.")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(a, k, v.strip() if isinstance(v, str) and k != "note" else v)
    a.updated_at = _now()
    audit(db, user, f"set action {a.status}", a.employee_id, a.title)
    db.commit()
    return _action_out(a)


@router.get("/actions")
def all_actions(status: Optional[str] = None, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    q = db.query(RetentionAction)
    if status:
        q = q.filter(RetentionAction.status == status)
    rows = q.order_by(RetentionAction.due_on).all()
    names = {e.id: e.name for e in db.query(Employee).all()}
    out = [_action_out(a, names) for a in rows]
    return {"actions": out, "open": sum(a["status"] == "open" for a in out), "overdue": sum(a["overdue"] for a in out),
            "done": sum(a["status"] == "done" for a in out)}


# ── 1:1 check-ins ─────────────────────────────────────────────────────────
class CheckInBody(BaseModel):
    note: str = Field(..., min_length=2, max_length=4000)
    mood: Optional[int] = Field(None, ge=1, le=4)


@router.get("/employees/{employee_id}/checkins")
def list_checkins(employee_id: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    _get(db, employee_id)
    rows = db.query(CheckIn).filter(CheckIn.employee_id == employee_id).order_by(CheckIn.at.desc()).all()
    return [{"id": c.id, "at": _iso(c.at), "author": c.author, "note": c.note, "mood": c.mood} for c in rows]


@router.post("/employees/{employee_id}/checkins", status_code=201)
def add_checkin(employee_id: str, body: CheckInBody, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    e = _get(db, employee_id)
    c = CheckIn(employee_id=e.id, author=user.name, note=body.note.strip(), mood=body.mood)
    db.add(c)
    audit(db, user, "logged check-in", e.name)
    db.commit()
    return {"id": c.id, "at": _iso(c.at), "author": c.author, "note": c.note, "mood": c.mood}


# ── Pulse survey ──────────────────────────────────────────────────────────
class PulseBody(BaseModel):
    engagement: int = Field(..., ge=1, le=4)
    work_life_balance: int = Field(..., ge=1, le=4)
    environment: int = Field(..., ge=1, le=4)
    involvement: int = Field(..., ge=1, le=4)
    comment: Optional[str] = Field(None, max_length=1000)


@router.post("/pulse", status_code=201)
def submit_pulse(body: PulseBody, db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    """An employee answers 4 questions. The answers become their 4 "feelings" facts and the score updates.
    HR sees the new score, never the raw answers of one person."""
    if not user.employee_id:
        raise HTTPException(400, "This account is not linked to an employee record.")
    e = _get(db, user.employee_id)
    db.add(PulseResponse(employee_id=e.id, **body.model_dump()))
    e.engagement_score = float(body.engagement)
    e.WorkLifeBalance = body.work_life_balance
    e.environment_satisfaction = body.environment
    e.job_involvement = body.involvement
    rescore(e)
    record_snapshot(db, e, "pulse")
    audit(db, user, "answered pulse survey", e.name)
    db.commit()
    return {"saved": True, "message": "Thanks. Your answers are saved."}


@router.get("/pulse/me")
def my_pulse(db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    if not user.employee_id:
        return {"last": None}
    p = (db.query(PulseResponse).filter(PulseResponse.employee_id == user.employee_id)
         .order_by(PulseResponse.at.desc()).first())
    if not p:
        return {"last": None}
    return {"last": {"at": _iso(p.at), "engagement": p.engagement, "work_life_balance": p.work_life_balance,
                     "environment": p.environment, "involvement": p.involvement}}


@router.get("/pulse/summary")
def pulse_summary(days: int = 90, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Team averages from the latest answer of each person. Groups under 3 people stay hidden."""
    since = _now() - timedelta(days=max(7, min(days, 365)))
    rows = db.query(PulseResponse).filter(PulseResponse.at >= since).order_by(PulseResponse.at).all()
    latest = {}
    for r in rows:
        latest[r.employee_id] = r
    depts = {e.id: e.department for e in active(db.query(Employee)).all()}
    groups = defaultdict(list)
    for pid, r in latest.items():
        if pid in depts:
            groups[depts[pid]].append(r)
    keys = ["engagement", "work_life_balance", "environment", "involvement"]

    def avg(rs):
        return {k: round(sum(getattr(r, k) for r in rs) / len(rs), 2) for k in keys}

    out = []
    for dept in sorted(set(depts.values())):
        rs = groups.get(dept, [])
        people = sum(1 for d in depts.values() if d == dept)
        shown = len(rs) >= MIN_GROUP
        out.append({"department": dept, "people": people, "answered": len(rs), "shown": shown,
                    "averages": avg(rs) if shown else None,
                    "comments": [r.comment for r in rs if r.comment] if shown else []})
    all_rs = [r for r in latest.values() if r.employee_id in depts]
    return {"days": days, "minGroup": MIN_GROUP, "answered": len(all_rs), "people": len(depts),
            "company": avg(all_rs) if len(all_rs) >= MIN_GROUP else None, "departments": out,
            "sample": any(r.sample for r in all_rs)}


# ── Exits ─────────────────────────────────────────────────────────────────
class ExitBody(BaseModel):
    left_on: date
    reason: str
    note: str = Field("", max_length=2000)


@router.get("/exits/reasons")
def exit_reasons():
    return EXIT_REASONS


@router.post("/employees/{employee_id}/exit", status_code=201)
def record_exit(employee_id: str, body: ExitBody, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    e = _get(db, employee_id)
    if body.reason not in EXIT_REASONS:
        raise HTTPException(422, f"Reason must be one of: {', '.join(EXIT_REASONS)}.")
    if body.left_on > date.today() + timedelta(days=90):
        raise HTTPException(422, "The leaving date is too far ahead.")
    if e.status == "left":
        raise HTTPException(409, "This person is already marked as left.")
    since = datetime.combine(body.left_on, datetime.min.time()) - timedelta(days=90)
    peak = max([s.score for s in db.query(RiskSnapshot).filter(RiskSnapshot.employee_id == e.id, RiskSnapshot.at >= since)]
               + [e.riskScore or 0])
    x = ExitRecord(employee_id=e.id, name=e.name, role=e.role, department=e.department, left_on=body.left_on,
                   reason=body.reason, note=body.note.strip(), last_score=e.riskScore, last_level=e.riskLevel,
                   peak_score_90d=round(peak, 3), created_by=user.name)
    e.status = "left"
    for a in db.query(RetentionAction).filter(RetentionAction.employee_id == e.id, RetentionAction.status == "open"):
        a.status, a.note = "skipped", (a.note + "\n" if a.note else "") + "Closed: the person left."
    db.add(x)
    audit(db, user, "recorded exit", e.name, body.reason)
    db.commit()
    return {"id": x.id, "saved": True}


@router.delete("/exits/{exit_id}", status_code=204)
def undo_exit(exit_id: str, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    x = db.get(ExitRecord, exit_id)
    if not x:
        raise HTTPException(404, "Exit record not found.")
    e = db.get(Employee, x.employee_id)
    if e:
        e.status = "active"
    audit(db, user, "undid exit", x.name)
    db.delete(x)
    db.commit()


@router.get("/exits")
def exits_report(db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Did the model see it coming? For each person who left: their band before leaving."""
    rows = db.query(ExitRecord).order_by(ExitRecord.left_on.desc()).all()
    n = len(rows)
    flagged_high = sum((x.last_level == "High") or ((x.peak_score_90d or 0) >= 0.4) for x in rows)
    flagged_any = sum((x.last_level in ("High", "Medium")) or ((x.peak_score_90d or 0) >= 0.2) for x in rows)
    regretted = [x for x in rows if x.reason not in ("Retired", "Let go")]
    return {
        "total": n,
        "flaggedHigh": flagged_high,
        "flaggedHighOrMedium": flagged_any,
        "caughtRate": round(flagged_any / n, 3) if n else None,
        "voluntary": len(regretted),
        "byReason": [{"reason": r, "count": c} for r, c in Counter(x.reason for x in rows).most_common()],
        "note": "Counts a person as flagged if they were High or Medium at their last score, or peaked there in the 90 days "
                "before leaving. With few exits this number moves a lot: read it after 20 or more.",
        "exits": [{"id": x.id, "employee_id": x.employee_id, "name": x.name, "role": x.role, "department": x.department,
                   "left_on": _iso(x.left_on), "reason": x.reason, "note": x.note, "last_score": x.last_score,
                   "last_level": x.last_level, "peak_score_90d": x.peak_score_90d} for x in rows],
    }


# ── Audit log ─────────────────────────────────────────────────────────────
@router.get("/audit")
def audit_log(limit: int = 200, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    rows = db.query(AuditEntry).order_by(AuditEntry.at.desc(), AuditEntry.id.desc()).limit(max(1, min(limit, 1000))).all()
    return [{"at": _iso(r.at), "actor": r.actor, "role": r.role, "action": r.action, "target": r.target,
             "detail": r.detail} for r in rows]
