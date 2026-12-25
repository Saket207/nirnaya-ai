from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field

# ── Shared Employee Schemas ──────────────────────────────────────────────

class EmployeeBase(BaseModel):
    name: str
    role: str
    department: str
    tenure_months: int = 0
    engagement_score: float = 3.0
    time_since_promotion_months: int = 0
    overtime_hours: float = 0.0
    JobLevel: int = 1
    WorkLifeBalance: int = 3
    pay_ratio: Optional[float] = None
    stock_option_level: Optional[int] = None
    environment_satisfaction: Optional[int] = None
    job_involvement: Optional[int] = None
    business_travel: Optional[int] = None
    num_companies_worked: Optional[int] = None
    total_working_years: Optional[int] = None
    skills: List[str] = Field(default_factory=list)
    profile_details: Optional[dict] = Field(default_factory=dict)

class EmployeeCreate(BaseModel):
    name: str
    role: str
    department: str
    tenure_months: Optional[int] = 0
    engagement_score: Optional[float] = 3.0
    time_since_promotion_months: Optional[int] = 0
    overtime_hours: Optional[float] = 0.0
    JobLevel: Optional[int] = 1
    WorkLifeBalance: Optional[int] = 3
    pay_ratio: Optional[float] = Field(None, ge=0.3, le=3)
    stock_option_level: Optional[int] = Field(None, ge=0, le=3)
    environment_satisfaction: Optional[int] = Field(None, ge=1, le=4)
    job_involvement: Optional[int] = Field(None, ge=1, le=4)
    business_travel: Optional[int] = Field(None, ge=0, le=2)
    num_companies_worked: Optional[int] = Field(None, ge=0, le=20)
    total_working_years: Optional[int] = Field(None, ge=0, le=50)
    skills: Optional[List[str]] = Field(default_factory=list)
    profile_details: Optional[dict] = Field(default_factory=dict)

class EmployeeUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    department: Optional[str] = None
    tenure_months: Optional[int] = None
    engagement_score: Optional[float] = None
    time_since_promotion_months: Optional[int] = None
    overtime_hours: Optional[float] = None
    JobLevel: Optional[int] = None
    WorkLifeBalance: Optional[int] = None
    pay_ratio: Optional[float] = Field(None, ge=0.3, le=3)
    stock_option_level: Optional[int] = Field(None, ge=0, le=3)
    environment_satisfaction: Optional[int] = Field(None, ge=1, le=4)
    job_involvement: Optional[int] = Field(None, ge=1, le=4)
    business_travel: Optional[int] = Field(None, ge=0, le=2)
    num_companies_worked: Optional[int] = Field(None, ge=0, le=20)
    total_working_years: Optional[int] = Field(None, ge=0, le=50)
    skills: Optional[List[str]] = None
    profile_details: Optional[dict] = None
    recommendedAction: Optional[str] = None

class EmployeeResponse(EmployeeBase):
    id: str
    riskScore: float = 0.0
    riskLevel: str = "Low"
    summary: str = ""
    reasons: List[str] = Field(default_factory=list)
    protectiveFactors: List[str] = Field(default_factory=list)
    recommendedAction: str = ""
    # Filled only by GET /risk/{id}: every fact with its effect, for charts.
    drivers: Optional[List[Dict[str, Any]]] = None
    timesAverage: Optional[float] = None
    baseline: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)


class SimulateRequest(BaseModel):
    """The six facts the model uses. Nothing is saved."""
    tenure_months: int = Field(0, ge=0, le=600)
    engagement_score: float = Field(3.0, ge=1, le=4)
    time_since_promotion_months: int = Field(0, ge=0, le=600)
    overtime_hours: float = Field(0.0, ge=0, le=80)
    JobLevel: int = Field(1, ge=1, le=5)
    WorkLifeBalance: int = Field(3, ge=1, le=4)
    pay_ratio: Optional[float] = Field(None, ge=0.3, le=3)
    stock_option_level: Optional[int] = Field(None, ge=0, le=3)
    environment_satisfaction: Optional[int] = Field(None, ge=1, le=4)
    job_involvement: Optional[int] = Field(None, ge=1, le=4)
    business_travel: Optional[int] = Field(None, ge=0, le=2)
    num_companies_worked: Optional[int] = Field(None, ge=0, le=20)
    total_working_years: Optional[int] = Field(None, ge=0, le=50)


# ── Risk Mitigation Response Schema ──────────────────────────────────────

class MitigationRequest(BaseModel):
    employee_id: Optional[str] = None
    context: Optional[str] = None

class MitigationResponse(BaseModel):
    employee_id: str
    recommendedAction: str
    status: str = "success"
    note: str = ""
    plan: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)


# ── Team Rollup Response Schema ──────────────────────────────────────────

class CommonRiskFactor(BaseModel):
    factor: str
    count: int

class TeamRiskSummaryResponse(BaseModel):
    department: str
    total_employees: int
    at_risk_count: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    common_risk_factors: List[CommonRiskFactor]
    summary: str
    averageRisk: float = 0.0
    people: List[dict] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


