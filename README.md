<div align="center">

<a href="https://cdn.jsdelivr.net/gh/Saket207/nirnaya-ai@main/docs/demo.mp4"><img src="docs/images/banner.webp" alt="Nirnaya AI: see who may leave, and why. The risk dashboard with sample employees." width="100%"></a>

<br><br>

![Python](https://img.shields.io/badge/Python-3.10%2B-b2553e?style=for-the-badge&labelColor=2a2522&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-b2553e?style=for-the-badge&labelColor=2a2522&logo=fastapi&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-b2553e?style=for-the-badge&labelColor=2a2522&logo=react&logoColor=white)
![8 tests](https://img.shields.io/badge/tests-8%20passing-d9684c?style=for-the-badge&labelColor=2a2522)

**[Open the live app: nirnaya-hr.vercel.app](https://nirnaya-hr.vercel.app)** (sign in with a demo account)

**[Watch the demo](#-demo-video)** &nbsp;·&nbsp; **[See the screens](#-every-screen-explained)** &nbsp;·&nbsp; **[Run it yourself](#-run-it-on-your-computer)** &nbsp;·&nbsp; **[Known limits](#-known-limits)**

</div>

<br>

**Nirnaya AI helps an HR team see which employees may leave, and why.** A machine learning model gives every employee a risk score. Then it explains the score in plain words, so a manager can do something about it before the exit interview. The project also has a "what if" check, a page for each team, a resume reader and a company policy helper.

It was made by **Team Curious Coders** at Dayananda Sagar College of Engineering, Bengaluru, for the DSCE Hackathon 2026 (theme: AI in HR).

<br>

## 📖 Contents

| Understand it | See it | Use it |
|---|---|---|
| [What the name means](#-what-the-name-means) | [Demo video](#-demo-video) | [Run it on your computer](#-run-it-on-your-computer) |
| [The problem](#-the-problem) | [Every screen, explained](#-every-screen-explained) | [The API](#-the-api) |
| [How it works](#-how-it-works) | [All features](#-all-features) | [Tests](#-tests) |
| [The model](#-the-model) | [Architecture](#-architecture) | [Known limits](#-known-limits) |

<br>

## 🧭 What the name means

**Nirnay** (निर्णय) is the Hindi word for **decision**. The score on the screen is only a signal. The decision always belongs to people.

<br>

## 💼 The problem

Most companies learn why a person left in the exit interview. By then it is too late.

| What usually happens | What Nirnaya AI does |
|---|---|
| Signs of stress sit in different files | Puts them together in one score for each person |
| A risk score is just a number | Shows the main reasons next to the number |
| Nobody knows what would help | Lets you change one thing and calculate again |
| Managers see people one by one | Also shows the common reasons in each department |

<br>

## 🎬 Demo video

<div align="center">

<a href="https://cdn.jsdelivr.net/gh/Saket207/nirnaya-ai@main/docs/demo.mp4"><img src="docs/images/demo-video.webp" alt="Play the Nirnaya AI demo video" width="85%"></a>

*Click the picture to play the video. It is 1 minute 34 seconds long, with voice and captions. You can also [download it](docs/demo.mp4).*

</div>

<br>

## 🔧 How it works

```mermaid
flowchart LR
  A["👤 Employee data<br/>6 numbers"] --> B["🌲 XGBoost<br/>gives a score"]
  B --> C["🔍 SHAP<br/>finds the reasons"]
  C --> D["💬 Plain words<br/>for the manager"]
  D --> E["🔁 Change something<br/>and calculate again"]
  E --> A
```

1. **The app reads six facts about a person:** time in the company, engagement, time since the last promotion, overtime, job level and work-life balance.
2. **An XGBoost model gives a score from 0% to 100%.** 70% or more is high risk, 40% to 69% is medium, and less than 40% is low.
3. **SHAP shows which facts pushed the score up or down.** The server turns them into short sentences.
4. **A manager can test a change.** For example, set overtime to zero and calculate again.

**A real example from the app.** Ananya is one of the sample employees:

| What we change | Her score |
|---|:---:|
| Nothing | 🔴 **92%** |
| Overtime from 20 hours to 0 | 🟠 **60%** |
| Work-life balance up to 3 out of 4 as well | 🟢 **38%** |

<br>

## 📸 Every screen, explained

All people and numbers in these pictures are **sample data**.

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/dashboard.webp" alt="Risk dashboard with 28 sample employees"><br><b>1. Risk dashboard</b><br><b>Question:</b> Who needs attention first?<br>The cards count high, medium and low risk. The list starts with the highest score. You can search, or choose one department.</td>
    <td width="50%" valign="top"><img src="docs/images/employee.webp" alt="One employee with a 92 percent score and four reasons"><br><b>2. One employee</b><br><b>Question:</b> Why is this score so high?<br>Red cards are reasons that raise the risk. Green cards are things that help this person stay.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/edit.webp" alt="Form where overtime is changed to zero"><br><b>3. Change something</b><br><b>Question:</b> What if the overtime stops?<br>An HR admin can edit the facts of a person. Here, overtime becomes zero.</td>
    <td width="50%" valign="top"><img src="docs/images/whatif.webp" alt="The same employee, now with a 38 percent score"><br><b>4. Calculate again</b><br><b>Question:</b> Did it help?<br>The model runs again, with a new score and new reasons. Here, the risk goes from high to low.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/team.webp" alt="Engineering team with a risk chart and the most common reasons"><br><b>5. Teams</b><br><b>Question:</b> Is it one person, or the whole team?<br>The chart counts low, medium and high risk. The list shows the most common reasons in the department.</td>
    <td width="50%" valign="top"><img src="docs/images/onboarding.webp" alt="A 90-day plan made from an uploaded resume"><br><b>6. New employees</b><br><b>Question:</b> What should a new person do first?<br>Upload a resume (PDF, DOCX or TXT). The server fills in the form, finds skills and makes a 30-60-90 day plan.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/policy.webp" alt="A policy question with an answer and its source file"><br><b>7. Company policies</b><br><b>Question:</b> How many days of leave do I get?<br>Ask in normal words. The answer shows the policy file it comes from.</td>
    <td width="50%" valign="top"><br><b>Colours</b><br>🔴 high risk, 🟠 medium risk, 🟢 low risk. Every colour also has its name and its number, so you never need to see colour to understand a page.</td>
  </tr>
</table>

<br>

## ✅ All features

| Feature | What it does | How it works today |
|---|---|---|
| **Risk score** | Says how likely a person is to leave | ✅ Real model on the server |
| **Reasons** | Up to four main reasons for each score | ✅ SHAP, turned into plain sentences |
| **What if** | Change the facts and calculate again | ✅ The model runs again every time |
| **Team pages** | Totals and common reasons for 10 departments | ✅ Calculated from the database |
| **Employee directory** | Add, edit, search and delete people | ✅ Saved in the database |
| **Resume reader** | Fills in the form from a file and finds skills | ✅ Python rules on the server, no paid AI needed |
| **30-60-90 day plan** | A first plan for a new employee | ✅ Made from the skills and the role |
| **Policy helper** | Answers questions about four policy files | 🟡 Ready answers inside the website. [Read more](#-known-limits) |
| **Suggested action** | One next step for each person | 🟡 Stored text and simple rules |
| **Activity data** (hours, messages, pay) | Shows how such data could look | 🟡 Simulated. Not connected to other tools |
| **Three views** | HR admin, manager and employee | 🟡 A demo switch, not a real login |

<br>

## 🌲 The model

| | |
|---|---|
| **Type** | XGBoost classifier, 100 trees, depth 4 |
| **Trained on** | [`ml/hr_data.csv`](ml/hr_data.csv): 1,470 sample HR records |
| **Uses** | 6 facts: time in the company, engagement, time since promotion, overtime, job level, work-life balance |
| **Explained with** | SHAP TreeExplainer |
| **Training code** | [`ml/train_model.py`](ml/train_model.py) |

### How good is it, honestly?

We tested it with 5-fold cross-validation, which means it was always checked on people it had not seen before.

| Measure | Result | What it means |
|---|:---:|---|
| Accuracy | **84%** | It sounds good, but 84% of the people in this data stayed. Always guessing "stays" gives the same result |
| ROC AUC | **0.73** | The better number. 0.5 is a coin flip and 1.0 is perfect. The model puts people in a useful order |
| Recall at 50% | **24%** | With a 50% limit, it finds about one in four of the people who leave |

So the score is good for deciding **who to talk to first**. It is not good enough to make a decision about anybody.

> [!IMPORTANT]
> Never use this score to fire, reject or judge a person. It is a student project, trained on sample data.

<br>

## 🏗 Architecture

```mermaid
flowchart TB
  subgraph Browser["🖥️ React website · port 3000"]
    Pages["Dashboard, employee, teams,<br/>onboarding, directory"]
    Policy["Policy helper<br/>ready answers"]
  end

  subgraph Server["⚡ FastAPI server · port 8000"]
    Emp["/employees"]
    Risk["/risk"]
    Team["/teams"]
    Onb["/onboarding"]
    Model["🌲 XGBoost + 🔍 SHAP"]
    Parser["📄 Resume reader"]
  end

  DB[("🗄️ SQLite or<br/>PostgreSQL")]

  Pages --> Emp --> DB
  Pages --> Risk --> Model
  Risk --> DB
  Pages --> Team --> DB
  Pages --> Onb --> Parser
```

| Tool | Job | Why this one |
|---|---|---|
| **React 18 + Vite** | Website | Fast to build and fast to open |
| **Tailwind CSS** | Design | One set of colours and sizes everywhere |
| **Recharts** | Charts | Ready charts made for React |
| **FastAPI** | Server | Checks all data and writes its own API page |
| **XGBoost** | Risk score | Strong on tables, and small enough for a laptop |
| **SHAP** | Reasons | Shows how much each fact changed the score |
| **SQLAlchemy** | Database | Uses SQLite when PostgreSQL isn't there |

### Folders

```text
nirnaya-ai/
├── backend/
│   ├── main.py              Starts the server
│   ├── seed.py              Adds 28 sample employees
│   ├── schemas.py           Checks for all data
│   ├── database/            Tables and the connection
│   ├── routes/              employees, risk, teams, onboarding
│   ├── models/risk_model.py Score, reasons and summary
│   └── genai/onboarding.py  Reads resumes and makes the 90-day plan
├── frontend/src/
│   ├── pages/               One file for each screen
│   ├── components/          Shared parts
│   └── api/api.js           Talks to the server, and holds the policy answers
├── ml/
│   ├── train_model.py       Trains the model
│   ├── hr_data.csv          Training data
│   ├── policy_docs/         Four sample company policies
│   └── policy_qa.py         Experiment: policy answers with ChromaDB and Groq
├── tests/test_backend.py    8 tests
└── docs/                    API notes, pictures and the demo video
```

<br>

## 🚀 Run it on your computer

**You need:** [Python](https://www.python.org/downloads/) 3.10 or newer, [Node.js](https://nodejs.org) 18 or newer, and [Git](https://git-scm.com). You don't need any API key.

### Step 1: Copy the project

```bash
git clone https://github.com/Saket207/nirnaya-ai.git
cd nirnaya-ai
```

### Step 2: Install the server

```bash
python -m venv venv
venv\Scripts\activate            # Windows
# source venv/bin/activate       # Mac and Linux
pip install -r requirements.txt
```

### Step 3: Train the model and add sample people

```bash
python ml/train_model.py
python -m backend.seed
```

> [!TIP]
> Don't skip the first command. The trained model isn't on GitHub, and the server can't start without it. It takes a few seconds.

### Step 4: Start the server

```bash
uvicorn backend.main:app --port 8000
```

Open **http://localhost:8000/docs** to see every API route.

### Step 5: Start the website

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** and choose a demo role. That's it!

<details>
<summary><b>Settings (all optional)</b></summary>

<br>

| Setting | Where | What it does |
|---|---|---|
| `DATABASE_URL` | `.env` | Your PostgreSQL address. Without it, the app makes a local SQLite file called `nirnaya.db` |
| `VITE_API_URL` | `frontend/.env` | Address of the server. Default is `http://localhost:8000` |
| `GROQ_API_KEY` | `.env` | Only for the experiment in `ml/policy_qa.py`. The website doesn't use it |

Never put `.env` on GitHub. This project already ignores it.

</details>

<br>

## 🔌 The API

| Method and address | What it does |
|---|---|
| `GET /employees` | All employees. Add `?department=Sales` to choose one team |
| `POST /employees` | Add a person |
| `GET` `PUT` `DELETE /employees/{id}` | Read, change or remove a person |
| `GET /employees/{id}/telemetry` | Simulated activity data |
| `GET /risk/{id}` | Run the model, save the score and return the reasons |
| `POST /risk/{id}/mitigation` | Suggested next step |
| `GET /teams/{department}/risk-summary` | Totals and common reasons for a department |
| `POST /onboarding/upload-resume` | Read a resume file |
| `POST /onboarding/parse-resume-text` | Read resume text |
| `POST /onboarding/chat` | Fill in a profile by chatting |
| `POST /onboarding/analyze` | Skills and a 90-day plan |

<details>
<summary><b>Example answer from <code>/risk/{id}</code></b></summary>

<br>

```json
{
  "id": "emp-eng-004",
  "name": "Ananya Verma",
  "riskScore": 0.92,
  "riskLevel": "High",
  "reasons": [
    "Still very new (8 months) — early tenure carries naturally higher flight risk",
    "Regularly working overtime — a known early indicator of burnout",
    "Lower job level (1) — may feel limited growth headroom",
    "Poor work-life balance rating (1/4)"
  ],
  "protectiveFactors": []
}
```

This is the main part of the answer. The full answer also has all the employee's details.

</details>

<br>

## 🧪 Tests

```bash
python -m pytest tests
```

There are **8 tests**, and all 8 passed on 20 December 2026. They check the server, the employee list, adding a person, the risk score, the suggested action, the team totals, the activity data and the two routes that aren't built yet.

<br>

## ⚠️ Known limits

We want this page to be honest, so here is what is not finished:

- **Sample data only.** No real company or employee is in this project.
- **The video shows an earlier home page.** We changed some words there, so they match what the app really does.
- **The policy helper is simple.** Its answers are written into the website and found by matching words. The version with a real AI search ([`ml/policy_qa.py`](ml/policy_qa.py)) works on its own, but the website doesn't use it yet. `/policy/ask` returns "not built yet" (501).
- **Suggested actions are not written by AI.** They are stored text and simple rules. `/mitigation/generate` also returns 501.
- **There is no real login.** The role buttons are for the demo. Don't put real people's data here.
- **Activity data is simulated.** It is not connected to any HR, login or survey tool.
- **The model was not checked for fairness.** That must happen before anyone uses a tool like this for real.
- **The live website uses a free server.** [nirnaya-hr.vercel.app](https://nirnaya-hr.vercel.app) needs about a minute to wake up, new data is erased when it sleeps, and the policy helper searches by keywords only.

### What we would do next

1. Connect the AI policy search to the website.
2. Add a real login with safe passwords.
3. Find more of the people who leave, with better data and a better limit.
4. Check the model for unfair results between groups.

<br>

## 👥 Team

**Team Curious Coders**, Dayananda Sagar College of Engineering (DSCE), Bengaluru.

<div align="center">
<br>

*The score is a signal. People should make the final decision.*

<sub>Demo video voice: <a href="https://elevenlabs.io">elevenlabs.io</a> (AI voice)</sub>

</div>
