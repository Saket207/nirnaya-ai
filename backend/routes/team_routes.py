from collections import Counter
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from typing import Optional

from pydantic import BaseModel, Field

from backend.auth import HR, require
from backend.database.db import get_db
from backend.database.models import Employee, User
from backend.models.risk_model import HIGH_FROM, MEDIUM_FROM, score_many
from backend.routes.risk_routes import facts_of
from backend.schemas import TeamRiskSummaryResponse, CommonRiskFactor
from backend.services import active

router = APIRouter(prefix="/teams", tags=["Team Risk Rollup"])

@router.get("/{department}/risk-summary", response_model=TeamRiskSummaryResponse)
def get_team_risk_summary(department: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """
    Get aggregated risk summary for a department, including counts of at-risk employees,
    risk level breakdown, and top common risk factors across team members.
    """
    employees = active(db.query(Employee)).filter(Employee.department.ilike(department)).all()
    if not employees:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No employees found for department '{department}'"
        )

    total_employees = len(employees)
    high_count = sum(1 for e in employees if e.riskLevel == "High")
    medium_count = sum(1 for e in employees if e.riskLevel == "Medium")
    low_count = sum(1 for e in employees if e.riskLevel == "Low")
    at_risk_employees = [e for e in employees if e.riskLevel in ["High", "Medium"]]
    at_risk_count = len(at_risk_employees)

    # Count reasons by kind ("Works overtime"), not by exact value ("18 hours a week").
    reason_counter = Counter()
    for emp in at_risk_employees:
        for reason in emp.reasons or []:
            reason_counter[reason.split(" (")[0]] += 1

    top_factors = [
        CommonRiskFactor(factor=factor, count=count)
        for factor, count in reason_counter.most_common(5)
    ]

    if at_risk_count == 0:
        summary = f"No one in {department} is at Medium or High risk ({total_employees} people)."
    else:
        main = ""
        if top_factors:
            f0 = top_factors[0]
            main = f" Most common reason: {f0.factor.lower()} ({f0.count} of them)."
        summary = (
            f"{at_risk_count} of {total_employees} people in {department} are at risk "
            f"({high_count} High, {medium_count} Medium).{main}"
        )

    people = sorted(
        (
            {
                "id": e.id, "name": e.name, "role": e.role,
                "riskScore": e.riskScore, "riskLevel": e.riskLevel,
                "mainReason": (e.reasons or [None])[0] if e.riskLevel != "Low" else None,
            }
            for e in employees
        ),
        key=lambda p: -(p["riskScore"] or 0),
    )

    return TeamRiskSummaryResponse(
        department=department,
        total_employees=total_employees,
        at_risk_count=at_risk_count,
        high_risk_count=high_count,
        medium_risk_count=medium_count,
        low_risk_count=low_count,
        common_risk_factors=top_factors,
        summary=summary,
        averageRisk=round(sum((e.riskScore or 0) for e in employees) / total_employees, 3),
        people=people,
    )


@router.get("", tags=["Team Risk Rollup"])
def company_overview(db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Whole company: people per band, each department's average risk, and the most common reasons."""
    employees = active(db.query(Employee)).all()
    by_dept: dict = {}
    reasons = Counter()
    for e in employees:
        d = by_dept.setdefault(e.department, {"department": e.department, "people": 0, "high": 0, "medium": 0, "low": 0, "riskSum": 0.0})
        d["people"] += 1
        d[(e.riskLevel or "Low").lower()] += 1
        d["riskSum"] += e.riskScore or 0
        if e.riskLevel in ("High", "Medium"):
            for r in e.reasons or []:
                reasons[r.split(" (")[0]] += 1
    departments = []
    for d in by_dept.values():
        d["averageRisk"] = round(d.pop("riskSum") / d["people"], 3)
        departments.append(d)
    departments.sort(key=lambda d: -d["averageRisk"])
    n = len(employees) or 1
    return {
        "people": len(employees),
        "high": sum(d["high"] for d in departments),
        "medium": sum(d["medium"] for d in departments),
        "low": sum(d["low"] for d in departments),
        "averageRisk": round(sum((e.riskScore or 0) for e in employees) / n, 3),
        "departments": departments,
        "topReasons": [{"reason": r, "count": c} for r, c in reasons.most_common(6)],
    }


class TeamWhatIf(BaseModel):
    department: Optional[str] = None  # empty = whole company
    overtime_cap: Optional[float] = Field(None, ge=0, le=40)
    min_work_life_balance: Optional[int] = Field(None, ge=1, le=4)
    min_engagement: Optional[float] = Field(None, ge=1, le=4)
    min_pay_ratio: Optional[float] = Field(None, ge=0.5, le=1.5)
    max_business_travel: Optional[int] = Field(None, ge=0, le=2)
    promote_after_months: Optional[int] = Field(None, ge=6, le=120)


def _band(p: float) -> str:
    return "High" if p >= HIGH_FROM else "Medium" if p >= MEDIUM_FROM else "Low"


@router.post("/simulate", tags=["Team Risk Rollup"])
def team_what_if(body: TeamWhatIf, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Applies one or more team-wide changes to everyone in scope and re-runs the model. Saves nothing."""
    q = active(db.query(Employee))
    if body.department:
        q = q.filter(Employee.department.ilike(body.department))
    people = q.all()
    if not people:
        raise HTTPException(status_code=404, detail="Nobody in that scope.")
    before_facts = [facts_of(e) for e in people]
    after_facts = []
    for f in before_facts:
        g = dict(f)
        if body.overtime_cap is not None:
            g["overtime_hours"] = min(float(g["overtime_hours"] or 0), body.overtime_cap)
        if body.min_work_life_balance is not None:
            g["WorkLifeBalance"] = max(int(g["WorkLifeBalance"] or 3), body.min_work_life_balance)
        if body.min_engagement is not None:
            g["engagement_score"] = max(float(g["engagement_score"] or 3), body.min_engagement)
        if body.min_pay_ratio is not None and g.get("pay_ratio") is not None:
            g["pay_ratio"] = max(float(g["pay_ratio"]), body.min_pay_ratio)
        if body.max_business_travel is not None and g.get("business_travel") is not None:
            g["business_travel"] = min(int(g["business_travel"]), body.max_business_travel)
        if body.promote_after_months is not None and (g["time_since_promotion_months"] or 0) > body.promote_after_months:
            g["time_since_promotion_months"] = 0
            g["JobLevel"] = min(5, int(g["JobLevel"] or 1) + 1)
        after_facts.append(g)
    before = score_many(before_facts)
    after = score_many(after_facts)
    changed = sorted(
        ({"id": e.id, "name": e.name, "department": e.department, "before": round(b, 3), "after": round(a, 3),
          "bandBefore": _band(b), "bandAfter": _band(a)} for e, b, a in zip(people, before, after) if abs(a - b) >= 0.005),
        key=lambda r: r["after"] - r["before"])
    n = len(people)
    return {
        "scope": body.department or "Whole company",
        "people": n,
        "averageBefore": round(sum(before) / n, 3),
        "averageAfter": round(sum(after) / n, 3),
        "highBefore": sum(p >= HIGH_FROM for p in before),
        "highAfter": sum(p >= HIGH_FROM for p in after),
        "atRiskBefore": sum(p >= MEDIUM_FROM for p in before),
        "atRiskAfter": sum(p >= MEDIUM_FROM for p in after),
        "changed": changed[:15],
        "note": "The model's scores if these changes happened to everyone in scope. A guide to which change matters most, not a promise.",
    }
