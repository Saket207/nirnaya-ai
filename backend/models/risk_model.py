"""Risk score and reasons for one employee.

The model and its model card are made by ml/train_model.py. This file only
loads them, scores a person and turns the SHAP values into plain sentences.
"""

import json
import os

import joblib
import pandas as pd
import shap

BASE_DIR = os.path.dirname(__file__)
model = joblib.load(os.path.join(BASE_DIR, "risk_model.pkl"))
explainer = shap.TreeExplainer(model)

with open(os.path.join(BASE_DIR, "model_card.json"), encoding="utf-8") as f:
    MODEL_CARD = json.load(f)

FEATURES = MODEL_CARD["features"]
HIGH_FROM = MODEL_CARD["bands"]["high_from"]
MEDIUM_FROM = MODEL_CARD["bands"]["medium_from"]
BASE_RATE = MODEL_CARD["base_rate"]

# The training data only says "works overtime: yes or no". We count 5 or more
# hours of overtime a week as "yes".
OVERTIME_YES_FROM_HOURS = 5.0

LABELS = {
    "tenure_months": "Time in the company",
    "engagement_score": "Engagement",
    "time_since_promotion_months": "Time since last promotion",
    "works_overtime": "Overtime",
    "JobLevel": "Job level",
    "WorkLifeBalance": "Work-life balance",
    "pay_ratio": "Pay compared with the same level",
    "stock_option_level": "Stock options",
    "environment_satisfaction": "Happiness with the work environment",
    "job_involvement": "Job involvement",
    "business_travel": "Business travel",
    "num_companies_worked": "Past employers",
    "total_working_years": "Total work experience",
}
DEFAULTS = MODEL_CARD.get("defaults", {})
# Facts the app stores, with the range a person can have.
EXTRA_FACTS = {
    "pay_ratio": (0.3, 3.0),
    "stock_option_level": (0, 3),
    "environment_satisfaction": (1, 4),
    "job_involvement": (1, 4),
    "business_travel": (0, 2),
    "num_companies_worked": (0, 20),
    "total_working_years": (0, 50),
}
TRAVEL_WORDS = {0: "no", 1: "some", 2: "frequent"}


def get_risk_level(score: float) -> str:
    if score >= HIGH_FROM:
        return "High"
    if score >= MEDIUM_FROM:
        return "Medium"
    return "Low"


def to_model_row(employee: dict) -> pd.DataFrame:
    """Builds the model input in the right column order, whatever order the dict has."""
    hours = float(employee.get("overtime_hours") or 0)
    row = {
        "tenure_months": float(employee.get("tenure_months") or 0),
        "engagement_score": float(employee.get("engagement_score") if employee.get("engagement_score") is not None else 3),
        "time_since_promotion_months": float(employee.get("time_since_promotion_months") or 0),
        "works_overtime": int(hours >= OVERTIME_YES_FROM_HOURS),
        "JobLevel": float(employee.get("JobLevel") or 1),
        "WorkLifeBalance": float(employee.get("WorkLifeBalance") or 3),
    }
    for key in EXTRA_FACTS:
        value = employee.get(key)
        row[key] = float(value) if value is not None else float(DEFAULTS.get(key, 0))
    # Total experience can't be shorter than the time in this company.
    row["total_working_years"] = max(row["total_working_years"], row["tenure_months"] / 12)
    return pd.DataFrame([row])[FEATURES]


def _fmt(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else f"{v:.1f}"


def sentence(feature: str, value: float, raises_risk: bool, hours: float = 0.0) -> str:
    """One short sentence about one fact. The words depend on the real value and on the direction."""
    v = _fmt(value)
    if feature == "engagement_score":
        if raises_risk:
            return f"Very low engagement ({v}/4)" if value <= 1.5 else f"Engagement below average ({v}/4)"
        return f"Good engagement ({v}/4)"
    if feature == "time_since_promotion_months":
        if raises_risk:
            return f"No promotion for {v} months, past the 24-month review point" if value >= 24 else f"No promotion for {v} months"
        return f"Promoted {v} months ago"
    if feature == "works_overtime":
        if raises_risk:
            return f"Works overtime ({_fmt(hours)} hours a week), an early sign of burnout"
        return "No regular overtime"
    if feature == "tenure_months":
        if raises_risk:
            return f"New in the company ({v} months)" if value <= 12 else f"Fairly short time in the company ({v} months)"
        return f"Long time in the company ({v} months)"
    if feature == "JobLevel":
        return f"Junior job level ({v} of 5)" if raises_risk else f"Senior job level ({v} of 5)"
    if feature == "WorkLifeBalance":
        return f"Poor work-life balance ({v}/4)" if raises_risk else f"Good work-life balance ({v}/4)"
    if feature == "pay_ratio":
        pct = round((value - 1) * 100)
        where = f"{abs(pct)}% below" if pct < 0 else (f"{pct}% above" if pct > 0 else "at")
        return f"Paid {where} the usual pay for this level" if raises_risk else f"Pay is {where} the usual pay for this level"
    if feature == "stock_option_level":
        return "No stock options" if value == 0 and raises_risk else (f"Stock option level {v} of 3")
    if feature == "environment_satisfaction":
        return f"Unhappy with the work environment ({v}/4)" if raises_risk else f"Happy with the work environment ({v}/4)"
    if feature == "job_involvement":
        return f"Low involvement in the job ({v}/4)" if raises_risk else f"Involved in the job ({v}/4)"
    if feature == "business_travel":
        return f"Travels for work ({TRAVEL_WORDS.get(int(value), v)} travel)" if raises_risk else f"Little business travel ({TRAVEL_WORDS.get(int(value), v)} travel)"
    if feature == "num_companies_worked":
        return f"Has changed jobs often ({v} past employers)" if raises_risk else f"Few past employers ({v})"
    if feature == "total_working_years":
        return f"Early in their career ({v} years of experience)" if raises_risk else f"Long work experience ({v} years)"
    return f"{feature} = {v}"


def get_risk_prediction(employee_data: dict, top_n: int = 4) -> dict:
    """Score one person.

    Returns the score, the band, a one-line summary, up to `top_n` reasons
    (risk-raising and protective), and `drivers`: every fact with its SHAP
    effect in percentage points, for charts.
    """
    row = to_model_row(employee_data)
    hours = float(employee_data.get("overtime_hours") or 0)
    score = float(model.predict_proba(row)[0][1])
    level = get_risk_level(score)

    # SHAP values are in log-odds. We spread the real change in probability
    # (score minus the average) over the facts in the same proportions, so the
    # drivers add up to the score shown on screen.
    sv = explainer.shap_values(row)[0]
    base = float(1 / (1 + pow(2.718281828459045, -float(explainer.expected_value))))
    total = float(sum(sv)) or 1.0
    drivers = []
    for feat, val in zip(FEATURES, sv):
        value = float(row[feat].iloc[0])
        drivers.append(
            {
                "feature": feat,
                "label": LABELS[feat],
                "value": hours if feat == "works_overtime" else value,
                "effect": round((score - base) * float(val) / total * 100, 1) if total else 0.0,
                "raisesRisk": bool(val > 0),
                "text": sentence(feat, value, val > 0, hours),
            }
        )
    drivers.sort(key=lambda d: -abs(d["effect"]))
    top = [d for d in drivers if abs(d["effect"]) >= 0.5][:top_n]
    reasons = [d["text"] for d in top if d["raisesRisk"]]
    protective = [d["text"] for d in top if not d["raisesRisk"]]

    pct = round(score * 100)
    times = score / BASE_RATE if BASE_RATE else 0
    opener = {"High": "High risk of leaving", "Medium": "Medium risk of leaving", "Low": "Low risk of leaving"}[level]
    summary = f"{opener} ({pct}%, {times:.1f}x the company average of {round(BASE_RATE * 100)}%)."
    if reasons:
        summary += f" Main reason: {reasons[0][0].lower()}{reasons[0][1:]}."

    return {
        "riskScore": round(score, 3),
        "riskLevel": level,
        "summary": summary,
        "reasons": reasons,
        "protectiveFactors": protective,
        "drivers": drivers,
        "baseline": round(base, 3),
        "timesAverage": round(times, 2),
    }


def score_many(people: list[dict]) -> list[float]:
    """Scores many people at once (no reasons). Used for team "what if" and history."""
    if not people:
        return []
    rows = pd.concat([to_model_row(p) for p in people], ignore_index=True)
    return [float(p) for p in model.predict_proba(rows)[:, 1]]
