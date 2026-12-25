"""Trains the attrition risk model and writes an honest model card.

Run from the project root:  python ml/train_model.py

What it does
1. Reads ml/hr_data.csv (1,470 sample HR records) and builds 6 features.
2. Checks the model with 5-fold cross-validation, repeated 3 times, so every
   number in the model card comes from people the model had not seen.
3. Trains the final model on all rows and saves it with the model card.

Why these settings
- 13 work facts instead of 6 lifted ROC AUC on unseen people from about
  0.765 to about 0.82. Age, gender and marital status are in the data but are
  left out on purpose: an HR tool must not judge people on them.
- Shallow trees (depth 2) scored better on unseen people than depth 4,
  because the data set is small.
- Monotone rules keep the "what if" check sensible: more overtime or a longer
  wait for promotion can never lower the risk, and more engagement, a better
  work-life balance, a longer tenure or a higher job level can never raise it.
- The data only says whether a person works overtime (yes or no), not how many
  hours. So the model uses yes or no, and the app counts 5 or more hours of
  overtime a week as "yes" (see OVERTIME_YES_FROM_HOURS).
"""

import json
import os
from datetime import date

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, brier_score_loss, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from xgboost import XGBClassifier

BASE_DIR = os.path.dirname(__file__)
CSV_PATH = os.path.join(BASE_DIR, "hr_data.csv")
MODEL_DIR = os.path.join(BASE_DIR, "..", "backend", "models")
MODEL_PATH = os.path.join(MODEL_DIR, "risk_model.pkl")
CARD_PATH = os.path.join(MODEL_DIR, "model_card.json")

FEATURES = [
    "tenure_months",
    "engagement_score",
    "time_since_promotion_months",
    "works_overtime",
    "JobLevel",
    "WorkLifeBalance",
    "pay_ratio",
    "stock_option_level",
    "environment_satisfaction",
    "job_involvement",
    "business_travel",
    "num_companies_worked",
    "total_working_years",
]
# -1: a higher value can only lower the risk. +1: it can only raise it. 0: no rule.
# Stock options have no rule: in the data, level 3 people leave more often than level 1 or 2.
MONOTONE = "(-1,-1,1,1,-1,-1,-1,0,-1,-1,1,1,-1)"
TRAVEL = {"Non-Travel": 0, "Travel_Rarely": 1, "Travel_Frequently": 2}
PARAMS = dict(
    n_estimators=300,
    max_depth=2,
    learning_rate=0.05,
    min_child_weight=5,
    monotone_constraints=MONOTONE,
    random_state=42,
    eval_metric="logloss",
)
# Risk bands. The average risk in the data is about 16%.
HIGH_FROM = 0.40
MEDIUM_FROM = 0.20


def load_data():
    df = pd.read_csv(CSV_PATH)
    X = pd.DataFrame(
        {
            "tenure_months": df["YearsAtCompany"] * 12,
            "engagement_score": df["JobSatisfaction"].astype(float),
            "time_since_promotion_months": df["YearsSinceLastPromotion"] * 12,
            "works_overtime": (df["OverTime"] == "Yes").astype(int),
            "JobLevel": df["JobLevel"],
            "WorkLifeBalance": df["WorkLifeBalance"],
            # Pay compared with the median pay at the same job level (compa-ratio).
            # A ratio works in any currency, so rupees and dollars give the same answer.
            "pay_ratio": df["MonthlyIncome"] / df.groupby("JobLevel")["MonthlyIncome"].transform("median"),
            "stock_option_level": df["StockOptionLevel"],
            "environment_satisfaction": df["EnvironmentSatisfaction"],
            "job_involvement": df["JobInvolvement"],
            "business_travel": df["BusinessTravel"].map(TRAVEL),
            "num_companies_worked": df["NumCompaniesWorked"],
            "total_working_years": df["TotalWorkingYears"],
        }
    )[FEATURES]
    y = (df["Attrition"] == "Yes").astype(int)
    return X, y, df


def band_stats(y, p, low, high=1.01):
    mask = (p >= low) & (p < high)
    return {
        "share_of_people": round(float(mask.mean()), 3),
        "share_who_left": round(float(y[mask].mean()), 3) if mask.any() else None,
    }


def evaluate(X, y):
    aucs, briers = [], []
    avg = np.zeros(len(y))
    for seed in range(3):
        cv = StratifiedKFold(5, shuffle=True, random_state=seed)
        p = cross_val_predict(XGBClassifier(**PARAMS), X, y, cv=cv, method="predict_proba")[:, 1]
        aucs.append(roc_auc_score(y, p))
        briers.append(brier_score_loss(y, p))
        avg += p / 3
    flagged = avg >= HIGH_FROM
    return {
        "method": "5-fold stratified cross-validation, repeated 3 times",
        "roc_auc": round(float(np.mean(aucs)), 3),
        "roc_auc_spread": round(float(np.std(aucs)), 3),
        "brier_score": round(float(np.mean(briers)), 3),
        "accuracy_at_50": round(float(accuracy_score(y, avg >= 0.5)), 3),
        "always_stays_accuracy": round(float(1 - y.mean()), 3),
        "high_band": {
            "precision": round(float(precision_score(y, flagged)), 3),
            "recall": round(float(recall_score(y, flagged)), 3),
            **band_stats(y, avg, HIGH_FROM),
        },
        "medium_band": band_stats(y, avg, MEDIUM_FROM, HIGH_FROM),
        "low_band": band_stats(y, avg, 0, MEDIUM_FROM),
    }, avg


def fairness(df, y, p):
    """How the model treats groups it never sees: gender, age band and marital status.

    Uses the same cross-validated scores as the metrics, so every person is scored by a
    model that was not trained on them.
    """
    groups = {
        "Gender": df["Gender"],
        "Age band": pd.cut(df["Age"], [0, 29, 39, 49, 120], labels=["Under 30", "30-39", "40-49", "50+"]).astype(str),
        "Marital status": df["MaritalStatus"],
    }
    out = {}
    for name, g in groups.items():
        rows = []
        order = ["Under 30", "30-39", "40-49", "50+"] if name == "Age band" else sorted(g.unique())
        for value in order:
            m = (g == value).to_numpy()
            yy, pp = y[m], p[m]
            high = pp >= HIGH_FROM
            rows.append({
                "group": str(value),
                "people": int(m.sum()),
                "left": round(float(yy.mean()), 3),
                "averageScore": round(float(pp.mean()), 3),
                "flaggedHigh": round(float(high.mean()), 3),
                "precisionHigh": round(float(yy[high].mean()), 3) if high.sum() >= 5 else None,
                "recallHigh": round(float(high[yy == 1].mean()), 3) if (yy == 1).sum() >= 5 else None,
                "rocAuc": round(float(roc_auc_score(yy, pp)), 3) if 5 <= yy.sum() <= len(yy) - 5 else None,
            })
        out[name] = rows
    return out


def main():
    X, y, df = load_data()
    metrics, oof = evaluate(X, y)
    model = XGBClassifier(**PARAMS).fit(X, y)
    os.makedirs(MODEL_DIR, exist_ok=True)
    joblib.dump(model, MODEL_PATH)

    importance = model.get_booster().get_score(importance_type="gain")
    total = sum(importance.values()) or 1
    card = {
        "name": "Nirnaya attrition risk model",
        "trained_on": "ml/hr_data.csv",
        "rows": int(len(y)),
        "base_rate": round(float(y.mean()), 3),
        "features": FEATURES,
        "model": {k: v for k, v in PARAMS.items() if k != "eval_metric"},
        "bands": {"high_from": HIGH_FROM, "medium_from": MEDIUM_FROM},
        "metrics": metrics,
        "feature_gain_share": {k: round(v / total, 3) for k, v in sorted(importance.items(), key=lambda x: -x[1])},
        "defaults": {k: float(X[k].median()) for k in FEATURES},
        "not_used": ["Age", "Gender", "MaritalStatus"],
        "fairness": fairness(df, y.to_numpy(), oof),
        "trained": date.today().isoformat(),
    }
    with open(CARD_PATH, "w", encoding="utf-8") as f:
        json.dump(card, f, indent=2)
    print(json.dumps(metrics, indent=2))
    print(f"Saved model to {os.path.abspath(MODEL_PATH)}")


if __name__ == "__main__":
    main()
