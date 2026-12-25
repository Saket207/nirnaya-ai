"""Reads an employee CSV for import, checking every value against the same limits as the API."""

import csv
import io

FIELDS = {
    # column: (type, min, max)
    "tenure_months": (int, 0, 600), "engagement_score": (float, 1, 4), "time_since_promotion_months": (int, 0, 600),
    "overtime_hours": (float, 0, 80), "JobLevel": (int, 1, 5), "WorkLifeBalance": (int, 1, 4),
    "pay_ratio": (float, 0.3, 3), "stock_option_level": (int, 0, 3), "environment_satisfaction": (int, 1, 4),
    "job_involvement": (int, 1, 4), "business_travel": (int, 0, 2), "num_companies_worked": (int, 0, 30),
    "total_working_years": (int, 0, 60),
}
ALIASES = {
    "employee id": "id", "full name": "name", "job title": "role", "title": "role", "dept": "department",
    "tenure": "tenure_months", "months in company": "tenure_months", "engagement": "engagement_score",
    "months since promotion": "time_since_promotion_months", "overtime": "overtime_hours",
    "overtime hours": "overtime_hours", "job level": "JobLevel", "level": "JobLevel", "joblevel": "JobLevel",
    "work life balance": "WorkLifeBalance", "work-life balance": "WorkLifeBalance", "worklifebalance": "WorkLifeBalance",
    "compa ratio": "pay_ratio", "pay ratio": "pay_ratio", "stock options": "stock_option_level",
    "environment": "environment_satisfaction", "involvement": "job_involvement", "travel": "business_travel",
    "past employers": "num_companies_worked", "total experience": "total_working_years",
}
TRAVEL_WORDS = {"none": 0, "no": 0, "non-travel": 0, "rarely": 1, "some": 1, "travel_rarely": 1, "frequent": 2,
                "frequently": 2, "travel_frequently": 2}


def _key(header: str) -> str:
    h = header.strip().strip("\ufeff")
    if h in FIELDS or h in ("id", "name", "role", "department"):
        return h
    low = h.lower().replace("_", " ").strip()
    if low in ("id", "name", "role", "department"):
        return low
    return ALIASES.get(low, next((f for f in FIELDS if f.lower() == h.lower()), ""))


def read_rows(data: bytes):
    """Returns ([(row number, clean row)], [errors]). A row with any error is skipped whole."""
    text = data.decode("utf-8-sig", errors="replace")
    reader = csv.reader(io.StringIO(text))
    try:
        header = next(reader)
    except StopIteration:
        return [], [{"row": 1, "field": "", "message": "The file is empty."}]
    keys = [_key(h) for h in header]
    missing = [c for c in ("name", "role", "department") if c not in keys]
    if missing:
        return [], [{"row": 1, "field": ", ".join(missing), "message": "Missing required column(s)."}]
    rows, errors = [], []
    for n, raw in enumerate(reader, start=2):
        if not any(cell.strip() for cell in raw):
            continue
        row, bad = {}, []
        for k, cell in zip(keys, raw):
            if not k:
                continue
            cell = cell.strip()
            if k in ("id", "name", "role", "department"):
                row[k] = cell[:120]
                continue
            if cell == "":
                row[k] = None
                continue
            kind, lo, hi = FIELDS[k]
            if k == "business_travel" and cell.lower() in TRAVEL_WORDS:
                row[k] = TRAVEL_WORDS[cell.lower()]
                continue
            try:
                v = float(cell)
                if kind is int:
                    if v != int(v):
                        raise ValueError
                    v = int(v)
            except ValueError:
                bad.append({"row": n, "field": k, "message": f"'{cell}' is not a {'whole ' if kind is int else ''}number."})
                continue
            if not lo <= v <= hi:
                bad.append({"row": n, "field": k, "message": f"{v} is outside {lo} to {hi}."})
                continue
            row[k] = v
        for c in ("name", "role", "department"):
            if not row.get(c):
                bad.append({"row": n, "field": c, "message": "Required."})
        if bad:
            errors.extend(bad)
        else:
            rows.append((n, row))
    return rows, errors
