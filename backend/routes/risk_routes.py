from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.auth import HR, audit, require
from backend.database.db import get_db
from backend.database.models import Employee, User
from backend.genai.mitigation import build_plan, recommended_action_text
from backend.models.risk_model import MODEL_CARD, get_risk_prediction
from backend.schemas import EmployeeResponse, MitigationRequest, MitigationResponse, SimulateRequest

router = APIRouter(prefix="/risk", tags=["Risk Reasoning"])

FACTS = ["tenure_months", "engagement_score", "time_since_promotion_months", "overtime_hours", "JobLevel", "WorkLifeBalance",
         "pay_ratio", "stock_option_level", "environment_satisfaction", "job_involvement", "business_travel",
         "num_companies_worked", "total_working_years"]


def facts_of(e: Employee) -> dict:
    return {k: getattr(e, k) for k in FACTS} | {"name": e.name}


def _get(db: Session, employee_id: str) -> Employee:
    employee = db.query(Employee).filter(Employee.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Employee with id '{employee_id}' not found")
    return employee


def rescore(employee: Employee) -> dict:
    """Runs the model for one stored employee and saves the result on the row."""
    prediction = get_risk_prediction(facts_of(employee))
    employee.riskScore = prediction["riskScore"]
    employee.riskLevel = prediction["riskLevel"]
    employee.summary = prediction["summary"]
    employee.reasons = prediction["reasons"]
    employee.protectiveFactors = prediction["protectiveFactors"]
    employee.recommendedAction = recommended_action_text(facts_of(employee))
    return prediction


@router.get("/model-card", tags=["Model"])
def model_card():
    """How the model was trained and how well it did on people it had not seen."""
    return MODEL_CARD


@router.post("/simulate")
def simulate(body: SimulateRequest):
    """Scores any set of facts without saving anything. Used by the live "what if" sliders."""
    return get_risk_prediction(body.model_dump())


@router.get("/{employeeId}", response_model=EmployeeResponse)
def compute_and_get_employee_risk(employeeId: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Scores one employee, saves the result and returns it with every driver for charts."""
    from backend.services import record_snapshot
    employee = _get(db, employeeId)
    prediction = rescore(employee)
    record_snapshot(db, employee, "update")
    audit(db, user, "viewed risk", employee.name)
    db.commit()
    db.refresh(employee)
    out = EmployeeResponse.model_validate(employee)
    out.drivers = prediction["drivers"]
    out.timesAverage = prediction["timesAverage"]
    out.baseline = prediction["baseline"]
    return out


@router.post("/{employeeId}/mitigation", response_model=MitigationResponse)
def get_risk_mitigation(employeeId: str, body: MitigationRequest = None, db: Session = Depends(get_db),
                        user: User = Depends(require(*HR))):
    """Retention plan: actions from the person's real reasons, each with the model's new score and a policy quote."""
    employee = _get(db, employeeId)
    plan = build_plan(facts_of(employee))
    return MitigationResponse(
        employee_id=employee.id,
        recommendedAction=recommended_action_text(facts_of(employee)),
        plan=plan,
        note=plan["note"],
    )
