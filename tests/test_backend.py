import sys
import os
import tempfile
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

# The tests create, change and delete records, so they always run on their own
# throw-away SQLite file. This must be set before the backend is imported, so a
# DATABASE_URL in .env (for example Supabase) is never touched by a test run.
_TEST_DB = os.path.join(tempfile.mkdtemp(prefix="nirnaya-test-"), "test.db").replace("\\", "/")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB}"

from backend.seed import seed_database  # noqa: E402

seed_database()

from fastapi.testclient import TestClient  # noqa: E402
from backend.main import app  # noqa: E402

DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "nirnaya-demo")


def signed_in(email: str) -> TestClient:
    c = TestClient(app)
    res = c.post("/auth/login", json={"email": email, "password": DEMO_PASSWORD})
    assert res.status_code == 200, res.text
    c.headers["Authorization"] = f"Bearer {res.json()['token']}"
    return c


client = signed_in("admin@nirnaya.demo")       # HR admin: can do everything
hr = signed_in("hr@nirnaya.demo")              # HR staff: reads and acts, can't edit records
staff = signed_in("employee@nirnaya.demo")     # employee: policy, onboarding, own pulse
anon = TestClient(app)

def test_health_check():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "online"

def test_list_employees():
    response = client.get("/employees")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 16

def test_create_and_get_employee():
    # 1. Create employee (simulating onboarding chat output)
    new_emp_payload = {
        "name": "Testing Candidate",
        "role": "QA Automation Engineer",
        "department": "Engineering",
        "tenure_months": 12,
        "engagement_score": 2.5,
        "time_since_promotion_months": 12,
        "overtime_hours": 10.0,
        "JobLevel": 1,
        "WorkLifeBalance": 2,
        "skills": ["PyTest", "Selenium", "CI/CD"]
    }
    create_res = client.post("/employees", json=new_emp_payload)
    assert create_res.status_code == 201
    created_emp = create_res.json()
    emp_id = created_emp["id"]
    assert created_emp["name"] == "Testing Candidate"

    # 2. Fetch created employee
    get_res = client.get(f"/employees/{emp_id}")
    assert get_res.status_code == 200
    assert get_res.json()["role"] == "QA Automation Engineer"

    # 3. Update employee
    update_res = client.put(f"/employees/{emp_id}", json={"engagement_score": 3.5})
    assert update_res.status_code == 200
    assert update_res.json()["engagement_score"] == 3.5

    # 4. Clean up test record
    del_res = client.delete(f"/employees/{emp_id}")
    assert del_res.status_code == 204

def test_compute_risk():
    # Fetch first seeded employee
    list_res = client.get("/employees")
    emp_id = list_res.json()[0]["id"]

    risk_res = client.get(f"/risk/{emp_id}")
    assert risk_res.status_code == 200
    risk_data = risk_res.json()
    assert "riskScore" in risk_data
    assert "riskLevel" in risk_data
    assert "reasons" in risk_data
    assert "protectiveFactors" in risk_data

def test_mitigation_placeholder():
    list_res = client.get("/employees")
    emp_id = list_res.json()[0]["id"]

    mit_res = client.post(f"/risk/{emp_id}/mitigation")
    assert mit_res.status_code == 200
    mit_data = mit_res.json()
    assert mit_data["employee_id"] == emp_id
    assert "recommendedAction" in mit_data

def test_team_risk_summary():
    team_res = client.get("/teams/Engineering/risk-summary")
    assert team_res.status_code == 200
    summary_data = team_res.json()
    assert summary_data["department"] == "Engineering"
    assert "total_employees" in summary_data
    assert "common_risk_factors" in summary_data

def test_onboarding_chat():
    onboarding_res = client.post("/onboarding/chat", json={"user_message": "Hello, I am Maya joining Engineering as Senior Backend Engineer"})
    assert onboarding_res.status_code == 200
    assert "reply" in onboarding_res.json()

def test_timeline_has_only_real_records():
    emp_id = client.get("/employees").json()[0]["id"]
    res = client.get(f"/employees/{emp_id}/timeline")
    assert res.status_code == 200
    kinds = {i["kind"] for i in res.json()}
    assert kinds <= {"score", "check-in", "pulse", "action"}
    assert client.get(f"/employees/{emp_id}/telemetry").status_code == 404  # the made-up feed is gone


# ── New tests: model, policy helper and retention plan ──────────────────

BASE = {"tenure_months": 24, "engagement_score": 2.0, "time_since_promotion_months": 24,
        "overtime_hours": 20.0, "JobLevel": 1, "WorkLifeBalance": 2}


def sim(**change):
    res = client.post("/risk/simulate", json={**BASE, **change})
    assert res.status_code == 200
    return res.json()


def test_less_overtime_never_raises_risk():
    scores = [sim(overtime_hours=h)["riskScore"] for h in (40, 20, 10, 5, 4, 0)]
    assert scores == sorted(scores, reverse=True)


def test_better_balance_and_engagement_never_raise_risk():
    assert sim(WorkLifeBalance=4)["riskScore"] <= sim(WorkLifeBalance=1)["riskScore"]
    assert sim(engagement_score=4)["riskScore"] <= sim(engagement_score=1)["riskScore"]


def test_drivers_add_up_to_the_score():
    r = sim()
    total = r["baseline"] * 100 + sum(d["effect"] for d in r["drivers"])
    assert abs(total - r["riskScore"] * 100) < 1.0


def test_fact_order_does_not_matter():
    from backend.models.risk_model import get_risk_prediction
    reordered = dict(reversed(list(BASE.items())))
    assert get_risk_prediction(BASE)["riskScore"] == get_risk_prediction(reordered)["riskScore"]


def test_simulate_rejects_impossible_values():
    assert client.post("/risk/simulate", json={**BASE, "WorkLifeBalance": 9}).status_code == 422


def test_new_employee_is_scored_at_once():
    res = client.post("/employees", json={"name": "Score Check", "role": "Analyst", "department": "Finance", **BASE})
    assert res.status_code == 201
    emp = res.json()
    assert emp["riskScore"] > 0 and emp["reasons"]
    upd = client.put(f"/employees/{emp['id']}", json={"overtime_hours": 0, "WorkLifeBalance": 4})
    assert upd.json()["riskScore"] < emp["riskScore"]
    client.delete(f"/employees/{emp['id']}")


def test_policy_answer_quotes_the_right_section():
    r = client.post("/policy/ask", json={"question": "Can I carry forward unused annual leave to the next year?"}).json()
    assert r["source"] == "leave_policy.txt"
    assert "Section 1.2" in r["policyCode"]
    assert "10 days" in r["answer"]


def test_policy_refuses_questions_it_cannot_answer():
    r = client.post("/policy/ask", json={"question": "What is the capital of France?"}).json()
    assert r["source"] == "Not covered by policy"


def test_retention_plan_lowers_risk_and_cites_policy():
    emp = client.post("/employees", json={"name": "Plan Check", "role": "Engineer", "department": "Engineering", **BASE}).json()
    plan = client.post(f"/risk/{emp['id']}/mitigation").json()["plan"]
    assert plan["actions"]
    for a in plan["actions"]:
        if a["riskAfter"] is not None:
            assert a["riskAfter"] <= plan["riskNow"]
    assert any(a["policy"] for a in plan["actions"])
    assert plan["riskIfAllDone"] < plan["riskNow"]
    client.delete(f"/employees/{emp['id']}")


def test_model_card_has_honest_metrics():
    card = client.get("/risk/model-card").json()
    assert card["metrics"]["roc_auc"] > 0.7
    assert "cross-validation" in card["metrics"]["method"]


def test_extra_facts_change_the_score():
    low_pay = sim(pay_ratio=0.7)["riskScore"]
    fair_pay = sim(pay_ratio=1.2)["riskScore"]
    assert low_pay >= fair_pay
    assert sim(business_travel=2)["riskScore"] >= sim(business_travel=0)["riskScore"]


def test_export_and_overview():
    csv_res = client.get("/employees/export.csv")
    assert csv_res.status_code == 200 and "risk_percent" in csv_res.text and "overtime_hours" in csv_res.text
    ov = client.get("/teams").json()
    assert ov["people"] == ov["high"] + ov["medium"] + ov["low"]


def test_resume_reader_uses_only_what_the_text_says():
    from backend.genai.onboarding import parse_resume_or_profile_text as read
    p = read("Riya Sharma\nSoftware Engineer | riya.s@example.com | +91 98765 43210\n"
             "3 years experience with Python and React.\nB.Tech in Computer Science from VIT Vellore, 2021\n"
             "Software Engineer at Razorpay, 2021 - present.")
    assert p["name"] == "Riya Sharma" and p["phone"] == "+91 98765 43210"
    assert p["education"] == [{"degree": "B.Tech", "institution": "VIT Vellore", "year": "2021"}]
    assert p["experience"][0]["company"] == "Razorpay"
    assert all(s["years"] == 3 for s in p["skills"])
    assert p["projects"] == []  # nothing invented
    empty = read("Looking forward to the new role")
    assert empty["location"] == "" and empty["education"] == [] and empty["name"] == ""


def test_chat_reads_the_name_but_not_verbs():
    from backend.genai.onboarding import parse_resume_or_profile_text as read
    assert read("Hi, I am Maya Iyer, a Backend Engineer")["name"] == "Maya Iyer"
    assert read("I am Joining soon as a recruiter")["name"] == ""


# ── Sign-in and roles ───────────────────────────────────────────────────

def test_sign_in_is_required_and_roles_are_enforced():
    assert anon.get("/employees").status_code == 401
    assert anon.post("/auth/login", json={"email": "admin@nirnaya.demo", "password": "wrong"}).status_code == 401
    assert staff.get("/employees").status_code == 403           # employees can't see risk scores
    assert hr.get("/employees").status_code == 200
    assert hr.post("/employees", json={"name": "X", "role": "Y", "department": "Z"}).status_code == 403
    assert anon.get("/risk/model-card").status_code == 200       # the model card is public
    assert staff.post("/policy/ask", json={"question": "How many sick days do I get?"}).status_code == 200
    bad = TestClient(app)
    bad.headers["Authorization"] = "Bearer abc.def"
    assert bad.get("/auth/me").status_code == 401


def test_passwords_are_hashed_and_tokens_are_signed():
    from backend.auth import check_password, hash_password, read_token
    h = hash_password("s3cret-pass")
    assert "s3cret-pass" not in h and check_password("s3cret-pass", h) and not check_password("other", h)
    token = client.headers["Authorization"].split()[1]
    body, sig = token.split(".")
    assert read_token(token) and read_token(f"{body}.{sig[:-2]}xx") is None


# ── History, actions, check-ins ─────────────────────────────────────────

def test_score_history_records_changes():
    emp = client.post("/employees", json={"name": "History Check", "role": "Engineer", "department": "Engineering", **BASE}).json()
    client.put(f"/employees/{emp['id']}", json={"overtime_hours": 0})
    hist = client.get(f"/employees/{emp['id']}/history").json()
    assert len(hist) == 2 and hist[1]["score"] < hist[0]["score"]
    client.delete(f"/employees/{emp['id']}")
    trend = client.get("/teams/history?days=60").json()
    assert trend["points"] and 0 <= trend["points"][-1]["averageRisk"] <= 1


def test_action_tracker_from_plan():
    emp = client.post("/employees", json={"name": "Action Check", "role": "Engineer", "department": "Engineering", **BASE}).json()
    plan = client.post(f"/risk/{emp['id']}/mitigation").json()["plan"]
    first = plan["actions"][0]
    a = hr.post(f"/employees/{emp['id']}/actions", json={"action_id": first["id"]})
    assert a.status_code == 201 and a.json()["risk_expected"] == first["riskAfter"]
    assert hr.post(f"/employees/{emp['id']}/actions", json={"action_id": first["id"]}).status_code == 409
    done = hr.patch(f"/actions/{a.json()['id']}", json={"status": "done", "note": "Moved two tickets"}).json()
    assert done["status"] == "done"
    assert hr.post(f"/employees/{emp['id']}/checkins", json={"note": "Felt better this week", "mood": 3}).status_code == 201
    assert len(hr.get(f"/employees/{emp['id']}/checkins").json()) == 1
    client.delete(f"/employees/{emp['id']}")


# ── Pulse survey ────────────────────────────────────────────────────────

def test_pulse_updates_own_facts_and_hides_small_groups():
    before = client.get("/employees/emp-eng-002").json()
    res = staff.post("/pulse", json={"engagement": 4, "work_life_balance": 4, "environment": 4, "involvement": 4})
    assert res.status_code == 201
    after = client.get("/employees/emp-eng-002").json()
    assert after["WorkLifeBalance"] == 4 and after["riskScore"] <= before["riskScore"]
    summary = hr.get("/pulse/summary").json()
    for d in summary["departments"]:
        assert d["shown"] == (d["answered"] >= 3)
        if not d["shown"]:
            assert d["averages"] is None and d["comments"] == []
    assert staff.get("/pulse/summary").status_code == 403
    # put Priya's facts back
    client.put("/employees/emp-eng-002", json={k: before[k] for k in ("engagement_score", "WorkLifeBalance",
                                                                       "environment_satisfaction", "job_involvement")})


# ── Exits ───────────────────────────────────────────────────────────────

def test_exit_is_recorded_and_can_be_undone():
    emp = client.post("/employees", json={"name": "Exit Check", "role": "Engineer", "department": "Engineering", **BASE}).json()
    r = client.post(f"/employees/{emp['id']}/exit", json={"left_on": "2026-12-20", "reason": "Workload or burnout"})
    assert r.status_code == 201
    assert all(e["id"] != emp["id"] for e in client.get("/employees").json())
    report = hr.get("/exits").json()
    mine = next(x for x in report["exits"] if x["employee_id"] == emp["id"])
    assert mine["last_level"] == emp["riskLevel"] and report["flaggedHighOrMedium"] >= 1
    assert client.post(f"/employees/{emp['id']}/exit", json={"left_on": "2026-12-20", "reason": "Bored"}).status_code in (409, 422)
    assert client.delete(f"/exits/{mine['id']}").status_code == 204
    assert any(e["id"] == emp["id"] for e in client.get("/employees").json())
    client.delete(f"/employees/{emp['id']}")


# ── Team what-if, CSV import, audit ─────────────────────────────────────

def test_team_what_if_capping_overtime_lowers_risk():
    r = hr.post("/teams/simulate", json={"department": "Engineering", "overtime_cap": 4}).json()
    assert r["averageAfter"] <= r["averageBefore"] and r["highAfter"] <= r["highBefore"]
    assert all(c["after"] <= c["before"] for c in r["changed"])


def test_csv_import_checks_then_saves():
    csv_text = ("name,role,department,overtime_hours,WorkLifeBalance,business_travel\n"
                "Import One,Analyst,Finance & Operations,12,2,frequent\n"
                "Import Two,Analyst,Finance & Operations,abc,9,1\n")
    files = {"file": ("people.csv", csv_text.encode(), "text/csv")}
    dry = client.post("/employees/import?dry_run=true", files=files).json()
    assert dry["added"] == 1 and dry["errorCount"] == 2
    assert not any(e["name"] == "Import One" for e in client.get("/employees").json())
    real = client.post("/employees/import?dry_run=false", files={"file": ("people.csv", csv_text.encode(), "text/csv")}).json()
    assert real["added"] == 1
    one = next(e for e in client.get("/employees").json() if e["name"] == "Import One")
    assert one["business_travel"] == 2 and one["riskScore"] > 0
    client.delete(f"/employees/{one['id']}")
    assert hr.post("/employees/import", files=files).status_code == 403


def test_audit_log_records_who_did_what():
    log = client.get("/audit").json()
    assert any(r["action"] == "deleted employee" for r in log)
    assert hr.get("/audit").status_code == 403


# ── Policy files and feedback ───────────────────────────────────────────

def test_uploaded_policy_is_searchable_and_removable():
    doc = ("Travel Safety Policy\nPolicy Code: POL-SAFE-001\n\n## Night cabs\n"
           "Employees travelling after 10 pm may book a cab and claim it. Keep the receipt.\n")
    up = client.post("/policy/documents", files={"file": ("travel_safety.md", doc.encode(), "text/markdown")})
    assert up.status_code == 201 and up.json()["doc_id"] == "POL-SAFE-001"
    ans = staff.post("/policy/ask", json={"question": "Can I take a cab home late at night after 10 pm?"}).json()
    assert ans["policyCode"] == "POL-SAFE-001 (Section 1.0)"
    assert "book a cab" in ans["answer"]
    assert client.delete(f"/policy/documents/{up.json()['id']}").status_code == 204
    again = staff.post("/policy/ask", json={"question": "Can I take a cab home late at night after 10 pm?"}).json()
    assert again["policyCode"] != "POL-SAFE-001 (Section 1.0)"


def test_refused_questions_reach_hr():
    staff.post("/policy/ask", json={"question": "Is there a gym membership benefit?"})
    staff.post("/policy/feedback", json={"question": "How many sick days do I get?", "answered_with": "x", "helpful": False})
    report = hr.get("/policy/feedback").json()
    assert any(i["question"] == "Is there a gym membership benefit?" for i in report["items"])
    assert report["notHelpful"] >= 1


# ── Onboarding checklist and internal moves ────────────────────────────

def test_onboarding_checklist_with_buddy_and_policy_dates():
    emp = client.post("/employees", json={"name": "New Joiner", "role": "Backend Engineer", "department": "Engineering",
                                          "tenure_months": 0, "skills": ["Python", "Docker"]}).json()
    c = hr.post(f"/onboarding/{emp['id']}/start", json={"start_date": "2026-12-01"}).json()
    assert c["total"] >= 9 and c["buddy"] and c["buddy"]["id"] != emp["id"]
    learn = next(t for t in c["tasks"] if "learning budget, which" in t["title"] or "learning budget (it opens" in t["title"])
    assert learn["policy_code"].startswith("POL-FIN-EXP-2026-V1") and learn["due_on"] >= "2027-01-30"
    tick = hr.patch(f"/onboarding/tasks/{c['tasks'][0]['id']}", json={"done": True}).json()
    assert tick["done"] is True
    assert staff.get(f"/onboarding/{emp['id']}/checklist").status_code == 403
    client.delete(f"/employees/{emp['id']}")


def test_internal_moves_rank_by_skills():
    m = hr.get("/mobility/matches/emp-eng-003").json()  # Kubernetes, AWS, Terraform, CI/CD
    assert m["matches"] and m["matches"][0]["role"]["title"] == "Platform Engineer"
    assert m["policy"]["policyCode"].endswith("(Section 2.3)")
    roles = hr.get("/mobility/roles").json()
    platform = next(r for r in roles if r["title"] == "Platform Engineer")
    cands = hr.get(f"/mobility/candidates/{platform['id']}").json()["candidates"]
    assert cands[0]["score"] >= cands[-1]["score"]


def test_onboarding_plan_never_promises_money_before_the_policy_allows():
    a = client.post("/onboarding/analyze", json={"profile": {"name": "A", "role": "Engineer", "department": "Engineering",
                                                             "skills": [{"name": "Python"}]}}).json()
    first_month = " ".join(i["title"] for i in a["roadmap"][0]["items"])
    assert "$600" not in first_month and "claim" not in first_month.lower()
    codes = {k["policyCode"] for k in a["key_dates"]}
    assert "POL-OPS-002 (Section 2.1)" in codes and "POL-FIN-EXP-2026-V1 (Section 2.1)" in codes
    assert "readiness_score" not in a and 0 <= a["profile_completeness"] <= 100
