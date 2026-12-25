import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from backend.database.db import get_db
from backend.database.models import Employee
from backend.auth import ADMIN, HR, audit, require
from backend.database.models import User
from backend.schemas import EmployeeCreate, EmployeeUpdate, EmployeeResponse
from backend.routes.risk_routes import FACTS, rescore
from backend.services import active, record_snapshot

router = APIRouter(prefix="/employees", tags=["Employees"])

@router.post("", response_model=EmployeeResponse, status_code=status.HTTP_201_CREATED)
def create_employee(employee_in: EmployeeCreate, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    """
    Create a new employee record.
    The onboarding chat's parsed output will be POSTed here by GenAI teammate.
    """
    new_employee = Employee(
        id=str(uuid.uuid4()),
        name=employee_in.name,
        role=employee_in.role,
        department=employee_in.department,
        tenure_months=employee_in.tenure_months or 0,
        engagement_score=employee_in.engagement_score if employee_in.engagement_score is not None else 3.0,
        time_since_promotion_months=employee_in.time_since_promotion_months or 0,
        overtime_hours=employee_in.overtime_hours if employee_in.overtime_hours is not None else 0.0,
        JobLevel=employee_in.JobLevel or 1,
        WorkLifeBalance=employee_in.WorkLifeBalance or 3,
        skills=employee_in.skills or [],
        profile_details=employee_in.profile_details or {},
        pay_ratio=employee_in.pay_ratio,
        stock_option_level=employee_in.stock_option_level,
        environment_satisfaction=employee_in.environment_satisfaction,
        job_involvement=employee_in.job_involvement,
        business_travel=employee_in.business_travel,
        num_companies_worked=employee_in.num_companies_worked,
        total_working_years=employee_in.total_working_years,
    )
    rescore(new_employee)  # a new person gets a real score at once
    db.add(new_employee)
    db.flush()
    record_snapshot(db, new_employee, "created")
    audit(db, user, "added employee", new_employee.name, new_employee.department)
    db.commit()
    db.refresh(new_employee)
    return new_employee


@router.get("", response_model=List[EmployeeResponse])
def list_employees(department: Optional[str] = None, include_left: bool = False, db: Session = Depends(get_db),
                   user: User = Depends(require(*HR))):
    """People who work here (add include_left=true for everyone). Optionally one department."""
    query = db.query(Employee) if include_left else active(db.query(Employee))
    if department:
        query = query.filter(Employee.department.ilike(department))
    return query.all()


CSV_COLUMNS = ["id", "name", "role", "department"] + FACTS


@router.get("/export.csv")
def export_csv(db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Everyone who works here, highest risk first, with all 13 facts. Opens in Excel and can be imported back."""
    import csv, io
    from fastapi.responses import StreamingResponse
    rows = sorted(active(db.query(Employee)).all(), key=lambda e: -(e.riskScore or 0))
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(CSV_COLUMNS + ["risk_percent", "band", "main_reason", "suggested_action"])
    for e in rows:
        w.writerow([getattr(e, c) if getattr(e, c) is not None else "" for c in CSV_COLUMNS] +
                   [round((e.riskScore or 0) * 100), e.riskLevel, (e.reasons or [""])[0] if e.reasons else "", e.recommendedAction or ""])
    audit(db, user, "exported risk list", "", f"{len(rows)} people")
    db.commit()
    return StreamingResponse(iter(["\ufeff" + buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=nirnaya-risk-list.csv"})


@router.get("/import-template.csv")
def import_template(user: User = Depends(require(*ADMIN))):
    from fastapi.responses import Response
    head = ",".join(CSV_COLUMNS)
    example = ",,Asha Rao,Backend Engineer,Engineering,30,3,10,6,2,3,1.02,1,3,3,1,2,7".split(",", 1)[1]
    return Response("\ufeff" + head + "\n" + example + "\n", media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=nirnaya-import-template.csv"})


@router.post("/import")
async def import_csv(file: UploadFile = File(...), dry_run: bool = True, db: Session = Depends(get_db),
                     user: User = Depends(require(*ADMIN))):
    """Adds or updates people from a CSV. Rows with an id update that person; rows without one match by
    name + department, or are added. dry_run=true (the default) only checks the file."""
    from backend.importer import read_rows
    data = await file.read()
    if len(data) > 2 * 1024 * 1024:
        raise HTTPException(413, "The file is over 2 MB.")
    rows, errors = read_rows(data)
    by_id = {e.id: e for e in db.query(Employee).all()}
    by_key = {(e.name.strip().lower(), e.department.strip().lower()): e for e in by_id.values()}
    created = updated = 0
    preview = []
    for n, row in rows:
        e = by_id.get(row.get("id") or "") or by_key.get((row["name"].lower(), row["department"].lower()))
        action = "update" if e else "add"
        if not dry_run:
            if e is None:
                e = Employee(id=row.get("id") or str(uuid.uuid4()), skills=[], profile_details={}, status="active")
                db.add(e)
            for k, v in row.items():
                if k != "id" and v is not None:
                    setattr(e, k, v)
            rescore(e)
            db.flush()
            record_snapshot(db, e, "import")
        created += action == "add"
        updated += action == "update"
        if len(preview) < 8:
            preview.append({"row": n, "name": row["name"], "department": row["department"], "action": action})
    if not dry_run:
        audit(db, user, "imported CSV", file.filename or "", f"{created} added, {updated} updated, {len(errors)} errors")
        db.commit()
    return {"dryRun": dry_run, "added": created, "updated": updated, "errors": errors[:50], "errorCount": len(errors),
            "preview": preview}


@router.get("/{id}", response_model=EmployeeResponse)
def get_employee(id: str, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """
    Fetch a single employee record by ID.
    """
    employee = db.query(Employee).filter(Employee.id == id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Employee with id '{id}' not found"
        )
    return employee


@router.put("/{id}", response_model=EmployeeResponse)
def update_employee(id: str, employee_in: EmployeeUpdate, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    """
    Update an existing employee record.
    """
    employee = db.query(Employee).filter(Employee.id == id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Employee with id '{id}' not found"
        )

    update_data = employee_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(employee, field, value)
    if set(update_data) & set(FACTS):
        rescore(employee)  # any change to the 13 facts updates the score
        record_snapshot(db, employee, "update")
    audit(db, user, "edited employee", employee.name, ", ".join(sorted(update_data)))
    db.commit()
    db.refresh(employee)
    return employee


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_employee(id: str, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    """
    Delete an employee record by ID.
    """
    employee = db.query(Employee).filter(Employee.id == id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Employee with id '{id}' not found"
        )

    from backend.database.models import CheckIn, OnboardingTask, PulseResponse, RetentionAction, RiskSnapshot
    for model in (RiskSnapshot, RetentionAction, CheckIn, PulseResponse, OnboardingTask):
        db.query(model).filter(model.employee_id == employee.id).delete()
    audit(db, user, "deleted employee", employee.name)
    db.delete(employee)
    db.commit()
    return None
