"""Retention plan for one employee.

Each action comes from one of the person's real risk reasons. For every action
the model is run again with that one change, so the plan shows the new score it
would give. Each action also quotes the company policy that allows it.
No AI model writes this text: it is rules plus the risk model.
"""

from __future__ import annotations

from backend.genai.policy_qa import get_index
from backend.models.risk_model import HIGH_FROM, get_risk_prediction


def _policy(file: str, number: str) -> dict | None:
    for s in get_index().sections:
        if s.file == file and s.number == number:
            return {
                "source": s.file,
                "policyCode": f"{s.doc_id} (Section {s.number})",
                "section": f"{s.number} {s.title}",
                "quote": [l.strip().lstrip("-* ").strip() for l in s.lines],
            }
    return None


def _score(e: dict) -> float:
    return get_risk_prediction(e)["riskScore"]


def build_plan(employee: dict) -> dict:
    """employee: the six model facts plus name. Returns actions sorted by how much each lowers the risk."""
    now = get_risk_prediction(employee)
    name = employee.get("name") or "this person"
    first = name.split()[0]
    actions = []

    def add(key, title, why, steps, owner, days, change, policy):
        after = _score({**employee, **change}) if change else None
        actions.append(
            {
                "id": key,
                "title": title,
                "why": why,
                "steps": steps,
                "owner": owner,
                "dueInDays": days,
                "change": change,
                "riskAfter": after,
                "riskDrop": round(now["riskScore"] - after, 3) if after is not None else None,
                "policy": policy,
            }
        )

    hours = float(employee.get("overtime_hours") or 0)
    wlb = int(employee.get("WorkLifeBalance") or 3)
    eng = float(employee.get("engagement_score") if employee.get("engagement_score") is not None else 3)
    promo = int(employee.get("time_since_promotion_months") or 0)
    level = int(employee.get("JobLevel") or 1)
    tenure = int(employee.get("tenure_months") or 0)

    if hours >= 5:
        add("overtime", "Bring overtime under 5 hours a week",
            f"{first} works about {hours:g} extra hours a week.",
            ["Look at the next two sprints together and move or drop work.", "Agree that work messages after hours can wait for the next day.", "Check the hours again after 30 days."],
            "Direct manager", 14, {"overtime_hours": 0}, _policy("wfh_policy.txt", "4.1"))
    if wlb <= 2:
        add("balance", "Agree a workload and schedule plan",
            f"Work-life balance is rated {wlb} out of 4.",
            ["Ask what makes the week hard: hours, travel, meetings or deadlines.", "Use the hybrid rules to plan remote days around it.", "Write down one change and check it in a month."],
            "Direct manager", 21, {"WorkLifeBalance": min(4, wlb + 1)}, _policy("wfh_policy.txt", "1.1"))
    if promo >= 18:
        add("promotion", "Start a promotion review",
            f"No promotion for {promo} months." + (" The policy asks for a review after 24 months." if promo >= 24 else ""),
            ["Ask the department head for a level review before the next cycle.", "Share what is needed for the next level, in writing.", "Agree a date for the decision."],
            "Department head", 30, {"time_since_promotion_months": 0, "JobLevel": min(5, level + 1)}, _policy("code_of_conduct.txt", "2.1"))
    if eng <= 2.5:
        add("engagement", "Hold a stay interview and offer a project swap",
            f"Engagement is {eng:g} out of 4.",
            ["Ask: what keeps you here, and what would make you leave?", "Offer up to 6 hours a week on another team's project for 90 days.", "Follow up within two weeks with one clear change."],
            "Direct manager with HR partner", 10, {"engagement_score": min(4.0, eng + 1)}, _policy("code_of_conduct.txt", "2.3"))
    pay = employee.get("pay_ratio")
    env = employee.get("environment_satisfaction")
    travel = employee.get("business_travel")
    if pay is not None and pay < 0.9:
        add("pay", "Check pay against the same level",
            f"{first} is paid about {round((1 - pay) * 100)}% less than the usual pay for this job level.",
            ["Compare with people at the same level and with the market.", "If the gap has no clear reason, plan a correction in the next cycle.", "Tell the person when the review will happen."],
            "HR partner with department head", 30, {"pay_ratio": 1.0}, None)
    if env is not None and env <= 2:
        add("environment", "Fix what makes the workplace hard",
            f"Happiness with the work environment is {env} out of 4.",
            ["Ask what gets in the way: team, tools, space or noise.", "Fix one thing that is quick to change.", "If it is about people, use the escalation steps."],
            "Direct manager", 21, {"environment_satisfaction": min(4, env + 1)}, _policy("code_of_conduct.txt", "4.1"))
    if travel is not None and travel >= 2:
        add("travel", "Cut down business travel",
            f"{first} travels for work often.",
            ["List the trips of the next quarter and drop or share some.", "Use video calls where a visit is not needed.", "Check how it feels after one quarter."],
            "Direct manager", 30, {"business_travel": 1}, _policy("expense_policy.txt", "1.1"))
    if tenure <= 12:
        add("new_joiner", "Give extra support in the first year",
            f"{first} joined {tenure} months ago, and people leave most often in their first year.",
            ["Name a buddy outside the reporting line.", "Hold 30-60-90 day check-ins.", "Ask the new joiner what they expected that has not happened."],
            "HR partner", 7, None, None)
    if now["riskScore"] >= HIGH_FROM:
        add("bonus", "Consider a retention bonus",
            "The risk is high. A bonus can buy time, but it does not fix the reasons above.",
            ["Check that the person is a high performer and hard to replace.", "5% to 10% of base salary needs the manager and the department head.", "Above 10% (up to 15%) needs the CHRO and the CFO."],
            "Department head", 14, None, _policy("code_of_conduct.txt", "2.2"))

    changeable = {}
    for a in actions:
        if a["change"]:
            changeable.update(a["change"])
    combined = _score({**employee, **changeable}) if changeable else None
    actions.sort(key=lambda a: -(a["riskDrop"] or 0))

    if not actions or now["riskLevel"] == "Low":
        headline = f"Low risk. No action needed for {first} now. Keep regular check-ins."
    else:
        headline = f"Start with: {actions[0]['title'].lower()}."
    return {
        "employee": name,
        "riskNow": now["riskScore"],
        "riskLevel": now["riskLevel"],
        "riskIfAllDone": combined,
        "headline": headline,
        "actions": actions,
        "note": "The new scores come from the same risk model, run again with each change. They show which change matters most to the model, not a promise.",
    }


def recommended_action_text(employee: dict) -> str:
    """One line for lists and exports."""
    plan = build_plan(employee)
    if not plan["actions"] or plan["riskLevel"] == "Low":
        return plan["headline"]
    a = plan["actions"][0]
    text = f"{a['title']}. {a['why']}"
    if plan["riskIfAllDone"] is not None:
        steps = sum(1 for x in plan["actions"] if x["change"])
        text += f" With all {steps} changes, the model's risk would go from {round(plan['riskNow'] * 100)}% to {round(plan['riskIfAllDone'] * 100)}%."
    return text
