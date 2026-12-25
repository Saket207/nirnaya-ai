"""Onboarding helper, policy helper and policy files."""

import os
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.auth import ADMIN, EVERYONE, HR, audit, require
from backend.database.db import get_db
from backend.database.models import PolicyDocument, PolicyFeedback, User
from backend.genai import semantic
from backend.genai.mitigation import build_plan
from backend.genai.onboarding import (extract_text_from_file_bytes, generate_skill_analysis_and_roadmap,
                                      parse_resume_or_profile_text, process_onboarding_conversation)
from backend.genai.policy_qa import (answer_policy_question, built_in_documents, parse_uploaded,
                                     set_uploaded_documents)
from backend.routes.risk_routes import _get, facts_of

router = APIRouter(tags=["Onboarding and policy helpers"])

MAX_UPLOAD = 2 * 1024 * 1024  # 2 MB


class OnboardingChatRequest(BaseModel):
    user_message: str = Field(..., min_length=1, max_length=4000)
    session_id: Optional[str] = None
    current_profile: Optional[Dict[str, Any]] = None


class ResumeTextRequest(BaseModel):
    resume_text: str = Field(..., min_length=1, max_length=50000)
    current_profile: Optional[Dict[str, Any]] = None


class ProfileAnalyzeRequest(BaseModel):
    profile: Dict[str, Any]


class PolicyAskRequest(BaseModel):
    question: str
    employee_id: Optional[str] = None


class FeedbackRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=500)
    answered_with: Optional[str] = Field(None, max_length=120)
    helpful: bool
    comment: str = Field("", max_length=1000)


class GenAIMitigationRequest(BaseModel):
    employee_id: str
    prompt: Optional[str] = None


# ── Onboarding ────────────────────────────────────────────────────────────
@router.post("/onboarding/chat")
def onboarding_chat(body: OnboardingChatRequest, user: User = Depends(require(*EVERYONE))):
    """Reads what the new joiner types, fills the profile and asks for what is still missing."""
    return process_onboarding_conversation(user_message=body.user_message, current_profile=body.current_profile)


@router.post("/onboarding/parse-resume-text")
def parse_resume_text(body: ResumeTextRequest, user: User = Depends(require(*EVERYONE))):
    profile = parse_resume_or_profile_text(body.resume_text, body.current_profile)
    return {"status": "success", "profile": profile, "analysis": generate_skill_analysis_and_roadmap(profile),
            "source": "Nirnaya resume reader"}


@router.post("/onboarding/upload-resume")
async def upload_resume(file: UploadFile = File(...), user: User = Depends(require(*EVERYONE))):
    """PDF, DOCX or TXT, up to 2 MB."""
    contents = await file.read()
    if len(contents) > MAX_UPLOAD:
        raise HTTPException(413, "The file is over 2 MB.")
    text = extract_text_from_file_bytes(contents, file.filename or "")
    if not text or text.startswith("[") or len(text.strip()) < 20:
        raise HTTPException(400, "Couldn't read text from this file. If it is a scanned PDF, paste the text instead.")
    profile = parse_resume_or_profile_text(text)
    return {"status": "success", "filename": file.filename, "profile": profile,
            "analysis": generate_skill_analysis_and_roadmap(profile), "raw_text_length": len(text),
            "source": "Nirnaya resume reader"}


@router.post("/onboarding/analyze")
def analyze_profile(body: ProfileAnalyzeRequest, user: User = Depends(require(*EVERYONE))):
    return generate_skill_analysis_and_roadmap(body.profile)


# ── Policy helper ─────────────────────────────────────────────────────────
@router.post("/policy/ask")
def policy_ask(body: PolicyAskRequest, db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    """Answers from the policy files, word for word, with the file and section. Refused questions are logged for HR."""
    question = body.question.strip()
    if not question or len(question) > 500:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Please ask a question of 1 to 500 characters.")
    answer = answer_policy_question(question)
    if answer["source"] == "Not covered by policy":
        db.add(PolicyFeedback(question=question, answered_with=None, helpful=None))
        db.commit()
    return answer


@router.post("/policy/feedback", status_code=201)
def policy_feedback(body: FeedbackRequest, db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    db.add(PolicyFeedback(question=body.question.strip(), answered_with=body.answered_with, helpful=body.helpful,
                          comment=body.comment.strip()))
    db.commit()
    return {"saved": True}


@router.get("/policy/feedback")
def policy_feedback_report(db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    """Questions the helper refused or got wrong: the list of gaps to fix in the policy files."""
    rows = db.query(PolicyFeedback).order_by(PolicyFeedback.at.desc()).limit(300).all()
    votes = [r for r in rows if r.helpful is not None]
    return {
        "helpful": sum(1 for r in votes if r.helpful),
        "notHelpful": sum(1 for r in votes if not r.helpful),
        "refused": sum(1 for r in rows if r.helpful is None),
        "items": [{"at": r.at.isoformat() if r.at else None, "question": r.question, "answered_with": r.answered_with,
                   "helpful": r.helpful, "comment": r.comment} for r in rows if r.helpful is not True][:100],
    }


@router.get("/policy/status")
def policy_status(user: User = Depends(require(*EVERYONE))):
    return semantic.status()


@router.get("/policy/documents")
def list_documents(db: Session = Depends(get_db), user: User = Depends(require(*EVERYONE))):
    uploaded = [{"id": d.id, "filename": d.filename, "title": d.title, "doc_id": d.doc_id, "sections": d.sections,
                 "uploaded_by": d.uploaded_by, "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
                 "builtIn": False} for d in db.query(PolicyDocument).order_by(PolicyDocument.uploaded_at).all()]
    return built_in_documents() + uploaded


def reload_uploaded(db: Session) -> None:
    set_uploaded_documents([(d.filename, d.text) for d in db.query(PolicyDocument).all()])


@router.post("/policy/documents", status_code=201)
async def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    """Adds a company policy file (TXT, MD, PDF or DOCX, up to 2 MB). The helper searches it at once."""
    name = os.path.basename(file.filename or "policy.txt")
    if not name.lower().endswith((".txt", ".md", ".pdf", ".docx")):
        raise HTTPException(415, "Upload a .txt, .md, .pdf or .docx file.")
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "The file is over 2 MB.")
    text = data.decode("utf-8", errors="replace") if name.lower().endswith((".txt", ".md")) else extract_text_from_file_bytes(data, name)
    sections = parse_uploaded(name, text or "")
    if not sections:
        raise HTTPException(422, "No policy text found. Use headings (\"1.1 Title\" or \"## Title\") with the rules under them.")
    if db.query(PolicyDocument).filter(PolicyDocument.filename == name).first() or name in {d["filename"] for d in built_in_documents()}:
        raise HTTPException(409, "A policy file with this name already exists. Delete it first or rename the file.")
    doc = PolicyDocument(filename=name, title=sections[0].doc_title, doc_id=sections[0].doc_id, text=text,
                         sections=len(sections), uploaded_by=user.name)
    db.add(doc)
    audit(db, user, "uploaded policy", name, f"{len(sections)} sections")
    db.commit()
    reload_uploaded(db)
    return {"id": doc.id, "filename": name, "title": doc.title, "doc_id": doc.doc_id, "sections": len(sections),
            "preview": [{"section": f"{s.number} {s.title}", "lines": s.lines[:3]} for s in sections[:6]]}


@router.delete("/policy/documents/{doc_id}", status_code=204)
def delete_document(doc_id: str, db: Session = Depends(get_db), user: User = Depends(require(*ADMIN))):
    doc = db.get(PolicyDocument, doc_id)
    if not doc:
        raise HTTPException(404, "Only uploaded policy files can be deleted.")
    audit(db, user, "deleted policy", doc.filename)
    db.delete(doc)
    db.commit()
    reload_uploaded(db)


# ── Same plan as POST /risk/{id}/mitigation ─────────────────────────────────
@router.post("/mitigation/generate")
def mitigation_generate(body: GenAIMitigationRequest, db: Session = Depends(get_db), user: User = Depends(require(*HR))):
    return build_plan(facts_of(_get(db, body.employee_id)))
