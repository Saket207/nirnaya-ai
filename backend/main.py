import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.auth import ensure_demo_accounts
from backend.database.db import Base, SessionLocal, add_missing_columns, engine
from backend.genai import semantic
from backend.routes.auth_routes import router as auth_router
from backend.routes.employee_routes import router as employee_router
from backend.routes.genai_routes import reload_uploaded, router as genai_router
from backend.routes.people_routes import router as people_router
from backend.routes.risk_routes import router as risk_router
from backend.routes.team_routes import router as team_router
from backend.routes.workplace_routes import router as workplace_router

logging.basicConfig(level=logging.INFO)

# Tables are created on start-up; older tables get any new columns. Nothing is deleted.
Base.metadata.create_all(bind=engine)
add_missing_columns(engine)
with SessionLocal() as _db:
    ensure_demo_accounts(_db)
    reload_uploaded(_db)
semantic.warm_up()

app = FastAPI(
    title="Nirnaya API",
    description="Attrition risk with reasons, retention plans, policy answers with citations, and onboarding.",
    version="2.0.0",
)

# Set CORS_ORIGINS to your site's address in production, e.g. https://nirnaya.example.com
origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth_router, team_router, people_router, employee_router, risk_router, genai_router, workplace_router):
    app.include_router(r)


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "online", "app": "Nirnaya API", "version": "2.0.0", "policySearch": semantic.status()["mode"]}
