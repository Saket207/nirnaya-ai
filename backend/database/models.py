import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, Column, Date, DateTime, Float, Integer, String, Text
from backend.database.db import Base

class Employee(Base):
    __tablename__ = "employees"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String, nullable=False)
    role = Column(String, nullable=False)
    department = Column(String, nullable=False)
    
    # ML Features
    tenure_months = Column(Integer, default=0)
    engagement_score = Column(Float, default=3.0)
    time_since_promotion_months = Column(Integer, default=0)
    overtime_hours = Column(Float, default=0.0)
    JobLevel = Column(Integer, default=1)
    WorkLifeBalance = Column(Integer, default=3)
    # More work facts (added with the 13-fact model). Empty means "use the typical value".
    pay_ratio = Column(Float, nullable=True)  # pay / median pay at the same job level
    stock_option_level = Column(Integer, nullable=True)  # 0-3
    environment_satisfaction = Column(Integer, nullable=True)  # 1-4
    job_involvement = Column(Integer, nullable=True)  # 1-4
    business_travel = Column(Integer, nullable=True)  # 0 none, 1 some, 2 frequent
    num_companies_worked = Column(Integer, nullable=True)
    total_working_years = Column(Integer, nullable=True)
    
    # Skills array stored as JSON
    skills = Column(JSON, default=list)
    
    # Detailed Onboarding & Profile Metadata (Experience, Education, Projects, Goals)
    profile_details = Column(JSON, default=dict)
    
    # ML Risk Prediction Output
    riskScore = Column(Float, default=0.0)
    riskLevel = Column(String, default="Low")
    summary = Column(String, default="")
    reasons = Column(JSON, default=list)
    protectiveFactors = Column(JSON, default=list)
    
    # Risk Mitigation Action
    recommendedAction = Column(String, default="")

    # "active" or "left". Old rows have no value, which counts as active.
    status = Column(String, nullable=True, default="active")


# ── Accounts ──────────────────────────────────────────────────────────────
def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)  # stored as UTC


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True, default=_uuid)
    email = Column(String, nullable=False, unique=True, index=True)
    name = Column(String, nullable=False)
    role = Column(String, nullable=False)  # employee | hr_staff | hr_admin
    password_hash = Column(String, nullable=False)
    employee_id = Column(String, nullable=True)  # the employee record of an "employee" account
    created_at = Column(DateTime, default=_now)


# ── Risk over time ────────────────────────────────────────────────────────
class RiskSnapshot(Base):
    __tablename__ = "risk_snapshots"
    id = Column(Integer, primary_key=True, autoincrement=True)
    employee_id = Column(String, index=True, nullable=False)
    at = Column(DateTime, default=_now, index=True)
    score = Column(Float, nullable=False)
    level = Column(String, nullable=False)
    reason = Column(String, default="")
    source = Column(String, default="update")  # created | update | pulse | import | sample


# ── Acting on risk ────────────────────────────────────────────────────────
class RetentionAction(Base):
    __tablename__ = "retention_actions"
    id = Column(String, primary_key=True, default=_uuid)
    employee_id = Column(String, index=True, nullable=False)
    action_key = Column(String, default="custom")
    title = Column(String, nullable=False)
    owner = Column(String, default="Direct manager")
    due_on = Column(Date, nullable=True)
    status = Column(String, default="open")  # open | done | skipped
    note = Column(Text, default="")
    risk_before = Column(Float, nullable=True)
    risk_expected = Column(Float, nullable=True)  # the model's score if this change happens
    policy_code = Column(String, nullable=True)
    created_by = Column(String, default="")
    created_at = Column(DateTime, default=_now)
    updated_at = Column(DateTime, default=_now, onupdate=_now)


class CheckIn(Base):
    __tablename__ = "checkins"
    id = Column(String, primary_key=True, default=_uuid)
    employee_id = Column(String, index=True, nullable=False)
    at = Column(DateTime, default=_now)
    author = Column(String, default="")
    note = Column(Text, nullable=False)
    mood = Column(Integer, nullable=True)  # 1-4, how the person seemed


class PulseResponse(Base):
    __tablename__ = "pulse_responses"
    id = Column(String, primary_key=True, default=_uuid)
    employee_id = Column(String, index=True, nullable=False)
    at = Column(DateTime, default=_now, index=True)
    engagement = Column(Integer, nullable=False)
    work_life_balance = Column(Integer, nullable=False)
    environment = Column(Integer, nullable=False)
    involvement = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    sample = Column(Boolean, default=False)


class ExitRecord(Base):
    __tablename__ = "exits"
    id = Column(String, primary_key=True, default=_uuid)
    employee_id = Column(String, index=True, nullable=False)
    name = Column(String, nullable=False)
    role = Column(String, default="")
    department = Column(String, default="")
    left_on = Column(Date, nullable=False)
    reason = Column(String, nullable=False)
    note = Column(Text, default="")
    last_score = Column(Float, nullable=True)
    last_level = Column(String, nullable=True)
    peak_score_90d = Column(Float, nullable=True)
    created_by = Column(String, default="")
    created_at = Column(DateTime, default=_now)


class AuditEntry(Base):
    __tablename__ = "audit_log"
    id = Column(Integer, primary_key=True, autoincrement=True)
    at = Column(DateTime, default=_now, index=True)
    actor = Column(String, default="")
    role = Column(String, default="")
    action = Column(String, nullable=False)
    target = Column(String, default="")
    detail = Column(String, default="")


class PolicyDocument(Base):
    __tablename__ = "policy_documents"
    id = Column(String, primary_key=True, default=_uuid)
    filename = Column(String, nullable=False)
    title = Column(String, default="")
    doc_id = Column(String, default="")
    text = Column(Text, nullable=False)
    sections = Column(Integer, default=0)
    uploaded_by = Column(String, default="")
    uploaded_at = Column(DateTime, default=_now)


class OnboardingTask(Base):
    __tablename__ = "onboarding_tasks"
    id = Column(String, primary_key=True, default=_uuid)
    employee_id = Column(String, index=True, nullable=False)
    phase = Column(String, nullable=False)
    title = Column(String, nullable=False)
    policy_code = Column(String, nullable=True)
    due_on = Column(Date, nullable=True)
    done = Column(Boolean, default=False)
    done_at = Column(DateTime, nullable=True)
    position = Column(Integer, default=0)


class OpenRole(Base):
    __tablename__ = "open_roles"
    id = Column(String, primary_key=True, default=_uuid)
    title = Column(String, nullable=False)
    department = Column(String, nullable=False)
    level = Column(Integer, default=2)
    skills = Column(JSON, default=list)
    description = Column(Text, default="")
    status = Column(String, default="open")  # open | closed
    created_at = Column(DateTime, default=_now)


class PolicyFeedback(Base):
    __tablename__ = "policy_feedback"
    id = Column(String, primary_key=True, default=_uuid)
    at = Column(DateTime, default=_now, index=True)
    question = Column(Text, nullable=False)
    answered_with = Column(String, nullable=True)  # policy code, or empty when refused
    helpful = Column(Boolean, nullable=True)  # None = no vote yet (a refused question is logged automatically)
    comment = Column(Text, default="")
