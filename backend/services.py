"""Small helpers shared by the routes."""

from sqlalchemy import or_
from sqlalchemy.orm import Query, Session

from backend.database.models import Employee, RiskSnapshot


def active(query: Query) -> Query:
    """Only people who still work here."""
    return query.filter(or_(Employee.status.is_(None), Employee.status != "left"))


def record_snapshot(db: Session, e: Employee, source: str = "update", at=None) -> None:
    """Saves the score to the history when it changed since the last saved one."""
    last = (db.query(RiskSnapshot).filter(RiskSnapshot.employee_id == e.id)
            .order_by(RiskSnapshot.at.desc(), RiskSnapshot.id.desc()).first())
    if last and at is None and abs(last.score - (e.riskScore or 0)) < 0.0005 and last.level == e.riskLevel:
        return
    reason = (e.reasons or [""])[0] if e.riskLevel != "Low" and e.reasons else ""
    snap = RiskSnapshot(employee_id=e.id, score=e.riskScore or 0, level=e.riskLevel or "Low", reason=reason, source=source)
    if at is not None:
        snap.at = at
    db.add(snap)
