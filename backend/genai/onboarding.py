import os
import re
import json
from typing import Dict, Any, List, Optional
# ── Domain Skills & Department Taxonomies ──────────────────────────────────────
SKILL_TAXONOMY = {
    "Languages & Frameworks": [
        "Python", "FastAPI", "Django", "Flask", "JavaScript", "TypeScript", "React",
        "Next.js", "Node.js", "Express", "Java", "Spring Boot", "Go", "Golang", "Rust",
        "C++", "C#", ".NET", "PHP", "Ruby", "Rails", "HTML5", "CSS3", "Tailwind CSS"
    ],
    "Cloud & DevOps": [
        "AWS", "Google Cloud", "GCP", "Azure", "Docker", "Kubernetes", "Terraform",
        "CI/CD", "GitHub Actions", "GitLab CI", "Linux", "Nginx", "Helm", "Prometheus", "Grafana"
    ],
    "Data & AI": [
        "PostgreSQL", "MySQL", "MongoDB", "Redis", "Elasticsearch", "Kafka", "RabbitMQ",
        "PyTorch", "TensorFlow", "Scikit-Learn", "XGBoost", "Pandas", "NumPy", "Airflow",
        "Snowflake", "Databricks", "ChromaDB", "LangChain", "Vector DBs", "SQL"
    ],
    "Design & Product": [
        "Figma", "UI/UX", "User Research", "Prototyping", "Design Systems", "Agile",
        "Scrum", "Jira", "Product Strategy", "A/B Testing", "Mixpanel", "Analytics"
    ],
    "Business & HR": [
        "Talent Acquisition", "Technical Recruiting", "HRBP", "Employee Relations",
        "Compensation & Benefits", "B2B Sales", "Enterprise Sales", "CRM", "Salesforce",
        "Content Marketing", "SEO", "Growth Marketing", "Google Analytics", "HubSpot", "Workday", "Payroll"
    ],
    "Office & Analytics": [
        "Excel", "Power BI", "Tableau", "Tally", "QuickBooks", "Zendesk", "Intercom", "Git", "REST APIs", "GraphQL"
    ],
    "Security": [
        "Network Security", "SIEM", "Splunk", "Penetration Testing", "ISO 27001", "Firewalls", "IAM"
    ],
    "Testing": [
        "Pytest", "Jest", "Selenium", "Cypress", "Unit Testing"
    ],
    "Core Non-Technical": [
        "System Architecture", "Technical Leadership", "Cross-Functional Collaboration",
        "Mentorship", "Problem Solving", "Conflict Resolution", "Stakeholder Management"
    ]
}

# Order matters: the first match wins, so narrow teams come before broad ones
# ("data engineer" is Data & AI, not Engineering). Names match the sample company.
DEPARTMENT_MAP = {
    "Data & AI": ["data scientist", "data engineer", "data analyst", "machine learning", "ml engineer", "ai engineer", "analytics"],
    "Cybersecurity & IT": ["security", "cybersecurity", "soc analyst", "it support", "system administrator", "sysadmin", "network engineer"],
    "Design & UX": ["designer", "ui/ux", "ux", "ui", "design"],
    "Product": ["product manager", "product owner", "product analyst"],
    "Engineering": ["developer", "engineer", "devops", "architect", "programmer", "qa", "sre", "frontend", "backend", "full stack", "cloud"],
    "Customer Success": ["customer success", "support specialist", "customer support", "account manager"],
    "Sales": ["sales", "account executive", "bdr", "sdr", "business development"],
    "Human Resources": ["hr", "human resources", "recruiter", "talent", "hrbp", "people operations", "people ops"],
    "Finance & Operations": ["finance", "accountant", "controller", "operations", "payroll"],
    "Marketing": ["marketing", "growth", "seo", "content", "copywriter", "brand"],
}

# ── Text Extraction Helpers for Resumes ───────────────────────────────────────
def extract_text_from_file_bytes(file_bytes: bytes, filename: str) -> str:
    ext = filename.lower().split(".")[-1]
    text = ""

    if ext == "pdf":
        try:
            import pdfminer.high_level
            import io
            text = pdfminer.high_level.extract_text(io.BytesIO(file_bytes))
        except Exception as e:
            text = f"[PDF Extraction Warning: {e}]"
    elif ext in ["docx", "doc"]:
        try:
            import docx
            import io
            doc = docx.Document(io.BytesIO(file_bytes))
            text = "\n".join([p.text for p in doc.paragraphs if p.text.strip()])
        except Exception as e:
            text = f"[DOCX Extraction Warning: {e}]"
    else:
        try:
            text = file_bytes.decode("utf-8", errors="ignore")
        except Exception:
            text = str(file_bytes)

    return text.strip()


# ── Intelligent Resume / Profile Parser ───────────────────────────────────────
# Skill names that are also everyday words ("I go", "rust", "express delivery") must match exactly, capitals included.
CASE_SENSITIVE_SKILLS = {"Go", "Rust", "Express", "Rails", "Agile", "Analytics", "Helm", "Tally", "IAM", "Git"}

CITIES = ["Bengaluru", "Bangalore", "Mumbai", "Delhi", "New Delhi", "Gurugram", "Gurgaon", "Noida", "Hyderabad",
          "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Kochi", "Indore", "Chandigarh", "Coimbatore",
          "Mysuru", "Remote", "London", "Singapore", "Dubai", "New York", "San Francisco", "Berlin", "Toronto"]
DEGREES = [
    (r"\b(?:Ph\.?\s?D|Doctorate)\b", "PhD"),
    (r"\bM\.?\s?Tech\b", "M.Tech"), (r"\bMBA\b", "MBA"), (r"\bM\.?\s?Sc\b", "M.Sc"), (r"\bM\.E\.", "M.E."), (r"\bMCA\b", "MCA"),
    (r"\bMaster(?:'s)?\s+(?:of|in)\s+[A-Z][A-Za-z ]+", None),
    (r"\bB\.?\s?Tech\b", "B.Tech"), (r"\bB\.E\.|\bBE\b(?=\s+(?:in|\())", "B.E."), (r"\bB\.?\s?Sc\b", "B.Sc"),
    (r"\bBCA\b", "BCA"), (r"\bB\.?\s?Com\b", "B.Com"), (r"\bBBA\b", "BBA"),
    (r"\bBachelor(?:'s)?\s+(?:of|in)\s+[A-Z][A-Za-z ]+", None),
]
CERT_ISSUERS = {"AWS Certified": "Amazon Web Services", "GCP Certified": "Google Cloud", "Google Cloud Certified": "Google Cloud",
                "CKA": "Cloud Native Computing Foundation", "CKAD": "Cloud Native Computing Foundation", "PMP": "PMI",
                "Scrum Master": "Scrum Alliance", "Terraform Associate": "HashiCorp", "Azure Solutions": "Microsoft"}
INSTITUTION_HINT = r"(?:University|Institute|College|School|IIT|IIM|IISc|NIT|IIIT|VIT|BITS|Academy)"


def _years_of_experience(text: str):
    nums = [float(m) for m in re.findall(r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b", text, re.I)]
    return max(nums) if nums else None


def _find_year(text: str):
    m = re.findall(r"\b(19[89]\d|20[0-4]\d)\b", text)
    return m[-1] if m else ""


def parse_resume_or_profile_text(raw_text: str, current_profile: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Reads a resume or a chat message and fills in the profile.

    Rule: every value comes from the text. If the text doesn't say it, the
    field stays empty, so HR can see what is missing instead of trusting a guess.
    """
    profile = json.loads(json.dumps(current_profile)) if current_profile else {
        "name": "", "email": "", "phone": "", "location": "", "role": "", "department": "",
        "work_model": "", "JobLevel": 1, "total_years": None, "skills": [], "education": [], "experience": [],
        "certifications": [], "projects": [], "responsibilities": [],
        "career_goals": {"short_term": "", "long_term": "", "learning_preferences": []},
    }
    for key, empty in (("skills", []), ("education", []), ("experience", []), ("certifications", []), ("projects", []), ("responsibilities", [])):
        profile.setdefault(key, empty)
    text = raw_text or ""
    lower_text = text.lower()
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    chunks = [c.strip() for l in lines for c in re.split(r"(?<=[a-z0-9)])\.\s+(?=[A-Z0-9+])", l) if c.strip()]

    email = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", text)
    if email and not profile.get("email"):
        profile["email"] = email.group(0).strip(".")
    phone = re.search(r"(?<![\d\w])(?:\+?\d{1,3}[ -]?)?(?:\d[ -]?){9,11}\d(?![\d])", text)
    if phone and not profile.get("phone"):
        profile["phone"] = re.sub(r"\s+", " ", phone.group(0)).strip()

    if not profile.get("name"):
        said = re.search(r"\b(?i:i am|i'm|my name is|this is|name\s*:)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})", text)
        not_names = {"joining", "working", "looking", "applying", "interested", "new", "here", "from", "currently",
                     "a", "an", "the", "excited", "happy", "glad", "based", "part", "going", "ready", "also"}
        if said and said.group(1).split()[0].lower() not in not_names:
            profile["name"] = said.group(1).strip()
        else:
            heads = lines[:4] + [re.split(r"\s*[,|•·–-]\s*", lines[0])[0]] if lines else []
            for line in heads:
                words = line.split()
                if 2 <= len(words) <= 4 and all(w[:1].isupper() and w.replace(".", "").isalpha() for w in words) \
                        and not any(k in line.lower() for k in ["resume", "curriculum", "engineer", "developer", "manager", "designer", "analyst", "skills", "experience"]):
                    profile["name"] = line
                    break

    if not profile.get("location"):
        # The first city named wins, but not one inside a college name ("IIM Bangalore").
        hits = []
        for city in CITIES:
            for m in re.finditer(r"\b" + re.escape(city.lower()) + r"\b", lower_text):
                before = text[max(0, m.start() - 14):m.start()]
                if not re.search(INSTITUTION_HINT + r"[\s,]*$", before):
                    hits.append((m.start(), city))
        if hits:
            city = min(hits)[1]
            profile["location"] = "Bengaluru" if city == "Bangalore" else city

    if not profile.get("role"):
        common_roles = [
            "Senior Software Engineer", "Software Engineer", "Lead Frontend Engineer", "Frontend Engineer",
            "Senior Backend Engineer", "Backend Engineer", "Full Stack Developer", "Lead DevOps Engineer",
            "DevOps Engineer", "Data Scientist", "Data Engineer", "Data Analyst", "Machine Learning Engineer", "UI/UX Designer",
            "Product Designer", "Senior Product Manager", "Product Manager", "Product Analyst", "Enterprise Account Executive",
            "Account Executive", "HR Business Partner", "Talent Acquisition Specialist", "Recruiter", "Growth Marketing Lead",
            "Marketing Manager", "QA Engineer", "Site Reliability Engineer",
        ]
        for role in common_roles:
            if re.search(r"\b" + re.escape(role.lower()) + r"\b", lower_text):
                profile["role"] = role
                break
        if not profile.get("role"):
            said = re.search(r"\b(?:as an?|work as|working as|role\s*:)\s+((?:[a-z/+-]+\s){0,3}(?:developer|engineer|designer|analyst|manager|scientist|consultant|specialist|architect|recruiter|lead))\b", lower_text)
            if said:
                profile["role"] = " ".join(w if w in {"ui/ux", "qa"} else w.capitalize() for w in said.group(1).split()).replace("Ui/ux", "UI/UX")

    if not profile.get("department"):
        target = (profile.get("role") or "").lower()
        for dept, keywords in DEPARTMENT_MAP.items():
            if any(re.search(r"\b" + re.escape(k) + r"\b", target) for k in keywords):
                profile["department"] = dept
                break

    years = _years_of_experience(text)
    if years is not None:
        profile["total_years"] = years
    known_years = profile.get("total_years")
    if re.search(r"\b(?:principal|director|staff engineer|head of|lead)\b", lower_text) or (known_years or 0) >= 8:
        profile["JobLevel"] = 3
    elif re.search(r"\b(?:senior|sr\.?)\b", lower_text) or (known_years or 0) >= 4:
        profile["JobLevel"] = 2
    elif known_years is not None or "JobLevel" not in profile:
        profile["JobLevel"] = 1

    existing = {(s["name"] if isinstance(s, dict) else s).lower() for s in profile.get("skills", [])}
    found = []
    for category, skills in SKILL_TAXONOMY.items():
        for skill in skills:
            if skill.lower() in existing:
                continue
            ambiguous = skill in CASE_SENSITIVE_SKILLS
            hay, needle = (text, skill) if ambiguous else (lower_text, skill.lower())
            if re.search(r"(?<![\w.])" + re.escape(needle) + r"(?![\w])", hay):
                if known_years is None:
                    level = "Not stated"
                else:
                    level = "Advanced" if known_years >= 5 else ("Intermediate" if known_years >= 2 else "Beginner")
                found.append({"name": skill, "category": category, "proficiency": level,
                              "years": known_years, "is_primary": len(found) < 5})
                existing.add(skill.lower())
    profile["skills"].extend(found)

    for pattern, label in DEGREES:
        for m in re.finditer(pattern, text):
            degree = label or m.group(0).strip()
            if any(e.get("degree") == degree for e in profile["education"]):
                continue
            line = next((l for l in chunks if m.group(0) in l), m.group(0))
            inst = re.search(r"\b(?:from|at)\s+((?:[A-Z][\w.&'-]*\s?){1,6})", line)
            if not inst:
                inst = re.search(r"((?:[A-Z][\w.&'-]*\s){0,4}" + INSTITUTION_HINT + r"(?:\s(?:of\s)?[A-Z][\w.&'-]*){0,4})", line)
            profile["education"].append({"degree": degree, "institution": inst.group(1).strip(" ,.") if inst else "",
                                         "year": _find_year(line)})
            break

    for cert, issuer in CERT_ISSUERS.items():
        if re.search(r"\b" + re.escape(cert.lower()) + r"\b", lower_text) and not any(c.get("name") == cert for c in profile["certifications"]):
            line = next((l for l in chunks if cert.lower() in l.lower()), "")
            full = re.search(re.escape(cert) + r"(?:\s+(?:[A-Z][\w-]*|-))*", line, re.I)
            name = full.group(0).strip(" -") if full else cert
            profile["certifications"].append({"name": name, "issuer": issuer, "year": _find_year(line), "credId": ""})

    for line in chunks:
        for m in re.finditer(r"\b(?:at|@)\s+([A-Z][\w&-]*(?:\.[A-Za-z]+)?(?:\s[A-Z][\w&-]*){0,3})", line):
            company = m.group(1).strip(" ,.")
            if re.search(INSTITUTION_HINT, company) or any(e.get("company") == company for e in profile["experience"]):
                continue
            title = next((r for r in [profile.get("role")] if r and r.lower() in line.lower()), "")
            # Dates count only when they sit right after this company name.
            span = re.match(r"[\s,(]*((?:19|20)\d{2}\s*(?:-|–|to)\s*(?:(?:19|20)\d{2}|present|now))", line[m.end():], re.I)
            profile["experience"].append({"company": company, "role": title, "duration": span.group(1) if span else "", "description": line})

    for m in re.finditer(r"(?:Project|Initiative)\s*:\s*([^\n]+)", text, re.I):
        title = m.group(1).split(".")[0].strip()
        if title and not any(p.get("title") == title for p in profile["projects"]):
            stack = [s["name"] for s in profile["skills"] if re.search(r"\b" + re.escape(s["name"].lower()) + r"\b", m.group(1).lower())]
            profile["projects"].append({"title": title, "tech_stack": stack, "description": m.group(1).strip()})

    return profile


# ── Skill Gap Analysis & Personalized Onboarding Roadmap ────────────────────
# Skills often asked for in each department. A group like ("AWS", "GCP", "Azure") needs any one of them.
DEPARTMENT_SKILLS = {
    "Engineering": ["Git", "SQL", "Docker", ("AWS", "GCP", "Google Cloud", "Azure"), ("Pytest", "Jest", "Unit Testing", "Selenium", "Cypress"), "CI/CD"],
    "Data & AI": ["Python", "SQL", "Pandas", ("Scikit-Learn", "XGBoost", "PyTorch", "TensorFlow"), ("AWS", "GCP", "Google Cloud", "Azure"), "Git"],
    "Cybersecurity & IT": ["Linux", "Network Security", ("SIEM", "Splunk"), ("AWS", "GCP", "Google Cloud", "Azure"), "IAM"],
    "Design & UX": ["Figma", "User Research", "Prototyping", "Design Systems"],
    "Product": ["Jira", "Product Strategy", ("A/B Testing", "Mixpanel", "Analytics", "Google Analytics"), "SQL"],
    "Sales": [("CRM", "Salesforce", "HubSpot"), ("B2B Sales", "Enterprise Sales"), "Excel"],
    "Customer Success": [("CRM", "Salesforce", "HubSpot"), ("Zendesk", "Intercom"), "Excel"],
    "Marketing": ["SEO", "Content Marketing", ("Google Analytics", "Mixpanel", "Analytics"), ("HubSpot", "CRM")],
    "Human Resources": ["Talent Acquisition", "Employee Relations", "Compensation & Benefits", ("Workday", "Payroll")],
    "Finance & Operations": ["Excel", ("Tally", "QuickBooks"), ("Power BI", "Tableau")],
}

FIRST_WEEKS = {
    "Engineering": ("Ship a first small change with a peer reviewing it", "Own one feature in the team's sprint"),
    "Data & AI": ("Get data access and reproduce one existing report or model", "Deliver one analysis or model change end to end"),
    "Cybersecurity & IT": ("Get access to monitoring tools and shadow an on-call shift", "Handle tickets or alerts on your own"),
    "Design & UX": ("Read the design system and pair on one screen", "Own the design of one feature"),
    "Product": ("Meet each team you work with and read the roadmap", "Write and ship one small product spec"),
    "Sales": ("Shadow five client calls", "Run your own client calls with a senior colleague"),
    "Customer Success": ("Shadow support and learn the top ten customer questions", "Own a small group of accounts"),
    "Marketing": ("Learn the brand guide and current campaigns", "Run one campaign or piece of content"),
    "Human Resources": ("Learn the HR systems and the four policy files", "Own one hiring or people process"),
    "Finance & Operations": ("Learn the expense and approval flow", "Run one monthly report or close task"),
}


def _quote(file: str, number: str) -> dict | None:
    """The exact policy lines, from the same index the policy helper uses."""
    from backend.genai.policy_qa import _clean, get_index
    for sec in get_index().sections:
        if sec.file == file and sec.number == number:
            return {"policyCode": f"{sec.doc_id} (Section {sec.number})", "section": f"{sec.number} {sec.title}",
                    "quote": [_clean(l) for l in sec.lines]}
    return None


def _has(skill_names: set, need) -> bool:
    options = need if isinstance(need, tuple) else (need,)
    return any(o.lower() in skill_names for o in options)


def generate_skill_analysis_and_roadmap(profile: Dict[str, Any]) -> Dict[str, Any]:
    """What the resume shows, what it doesn't mention, a 30-60-90 day plan and the policy dates that matter.

    Nothing here is a guess about the person: strengths are skills and facts found in the
    text, gaps are common skills for the department that the text doesn't mention, and every
    policy item is quoted from the policy files.
    """
    department = profile.get("department") or ""
    skills = profile.get("skills", [])
    names = [s["name"] if isinstance(s, dict) else str(s) for s in skills]
    have = {n.lower() for n in names}

    strengths = []
    by_cat: Dict[str, list] = {}
    for s in skills:
        if isinstance(s, dict):
            by_cat.setdefault(s.get("category") or "Other", []).append(s["name"])
    for cat, items in by_cat.items():
        strengths.append(f"{cat}: {', '.join(items)}")
    if profile.get("total_years") is not None:
        strengths.append(f"{profile['total_years']:g} years of work experience (from the resume)")
    for c in profile.get("certifications", []):
        strengths.append(f"Certification: {c.get('name')}" + (f" ({c.get('year')})" if c.get("year") else ""))

    gaps = []
    for need in DEPARTMENT_SKILLS.get(department, []):
        if not _has(have, need):
            gaps.append(" or ".join(need) if isinstance(need, tuple) else need)
    opportunities = [f"Not mentioned in the resume: {g}. Often needed in {department}." for g in gaps]
    learning = _quote("expense_policy.txt", "2.1")
    if gaps and learning:
        opportunities.append("The $1,200 yearly learning budget can pay for courses once you pass 3 months of service "
                             f"({learning['policyCode']}).")

    first, second = FIRST_WEEKS.get(department, ("Meet your team and learn how work is tracked", "Own one piece of work end to end"))
    roadmap = [
        {"phase": "Day 1 - 30: Settle in", "focus": "Access, people and rules", "items": [
            {"title": "Set up your laptop and accounts. All work happens on company-managed laptops", "day": 3, "policy": _quote("wfh_policy.txt", "3.1")},
            {"title": "Learn the hybrid rules: 3 office days a week, Tuesday and Thursday in the office", "day": 5, "policy": _quote("wfh_policy.txt", "1.1")},
            {"title": "Read the Code of Conduct, including how to raise a concern", "day": 10, "policy": _quote("code_of_conduct.txt", "4.1")},
            {"title": first, "day": 21, "policy": None},
            {"title": "First 1:1 with your manager about goals for the first 90 days", "day": 7, "policy": None},
        ]},
        {"phase": "Day 31 - 60: Start delivering", "focus": "Own real work", "items": [
            {"title": second, "day": 50, "policy": None},
            {"title": "Pick a course or certification for the learning budget (it opens after 3 months)", "day": 60, "policy": learning},
            {"title": "Ask your buddy and manager for feedback", "day": 45, "policy": None},
        ]},
        {"phase": "Day 61 - 90: Grow", "focus": "Review and next steps", "items": [
            {"title": "90-day review with your manager and HR partner", "day": 90, "policy": None},
            {"title": "After the 90-day probation, claim the home office reimbursement of up to $600", "day": 90, "policy": _quote("wfh_policy.txt", "2.1")},
            {"title": "Use the learning budget now that 3 months of service are done", "day": 92, "policy": learning},
        ]},
    ]
    for phase in roadmap:
        phase["items"].sort(key=lambda i: i["day"])
        phase["milestones"] = [i["title"] for i in phase["items"]]

    key_dates = []
    for title, when, file, number in [
        ("Annual leave: 18 days a year, earned 1.5 days a month", "From day 1", "leave_policy.txt", "1.1"),
        ("Sick leave: 12 days a year", "From day 1", "leave_policy.txt", "2.1"),
        ("Internet allowance: $50 a month for hybrid staff", "From day 1", "wfh_policy.txt", "2.2"),
        ("Home office reimbursement: up to $600, once", "After the 90-day probation", "wfh_policy.txt", "2.1"),
        ("Learning budget: up to $1,200 a year", "After 3 months of service", "expense_policy.txt", "2.1"),
        ("Internal transfer to another team", "After 9 months in the role, rating 3.0 or higher", "code_of_conduct.txt", "2.3"),
        ("Fully remote work", "After 18 months, with strong reviews", "wfh_policy.txt", "1.3"),
    ]:
        q = _quote(file, number)
        if q:
            key_dates.append({"title": title, "when": when, **q})

    required = [("name", "Full name"), ("email", "Email address"), ("phone", "Phone number"), ("role", "Job role"),
                ("department", "Department")]
    missing_items = [label for key, label in required if not profile.get(key)]
    checks = [bool(profile.get(k)) for k, _ in required] + [len(names) >= 3, bool(profile.get("education")),
                                                           bool(profile.get("experience")), profile.get("total_years") is not None]
    return {
        "strengths": strengths,
        "opportunities": opportunities,
        "gaps": gaps,
        "roadmap": roadmap,
        "policy_benefits": [{"title": k["title"], "value": k["when"], "policy": k["policyCode"], "details": " ".join(k["quote"])}
                            for k in key_dates],
        "key_dates": key_dates,
        "missing_items": missing_items,
        "profile_completeness": round(100 * sum(checks) / len(checks)),
    }


def _join(items: list) -> str:
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


# ── Conversational Chat Agent ───────────────────────────────────────────────
def process_onboarding_conversation(user_message: str, current_profile: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    # 1. Parse text against profile
    updated_profile = parse_resume_or_profile_text(user_message, current_profile)

    # 2. Analyze profile
    analysis = generate_skill_analysis_and_roadmap(updated_profile)

    # 3. Formulate conversational response
    name = updated_profile.get("name")
    role = updated_profile.get("role")
    dept = updated_profile.get("department")

    missing = analysis["missing_items"]

    if not missing:
        reply = (f"Thanks, {name}. I have you down as {role} in {dept}. I also made a 30-60-90 day plan "
                 f"and listed the policy dates that matter for you. Please check the profile and fix anything I read wrong.")
    else:
        noted = ", ".join(filter(None, [f"name {name}" if name else "", f"role {role}" if role else "",
                                        f"department {dept}" if dept else ""]))
        reply = ((f"Noted: {noted}. " if noted else "Thanks. ") +
                 f"Could you also tell me your {_join([m.lower() for m in missing])}?")

    return {
        "reply": reply,
        "profile": updated_profile,
        "analysis": analysis,
        "is_complete": len(missing) == 0,
        "source": "Nirnaya onboarding (rule-based, reads only what you typed)"
    }
