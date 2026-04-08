"""HokieHints — FastAPI backend for tiered AI coding hints."""

from __future__ import annotations

import datetime
import hashlib
import uuid

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from config import settings
from database import Base, engine, get_db
import debug_relay
from llm import extract_questions, generate_hint
from models import Assignment, HintInteraction, HintSession
from schemas import (
    AssignmentCreate,
    AssignmentOut,
    HintRequest,
    HintResponse,
    PageScanRequest,
    PageScanResponse,
    SessionStatus,
)

Base.metadata.create_all(bind=engine)

app = FastAPI(title="HokieHints", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ──────────────────────────────────────────────
#  Hint endpoints
# ──────────────────────────────────────────────


def _get_or_create_session(
    db: Session, student_id: str, assignment_id: int
) -> HintSession:
    session = (
        db.query(HintSession)
        .filter_by(student_id=student_id, assignment_id=assignment_id)
        .order_by(HintSession.created_at.desc())
        .first()
    )
    if not session:
        session = HintSession(student_id=student_id, assignment_id=assignment_id)
        db.add(session)
        db.commit()
        db.refresh(session)
    return session


def _check_cooldown(
    session: HintSession, next_tier: int, assignment: Assignment
) -> datetime.datetime | None:
    """Return the datetime when next_tier becomes available, or None if ready now."""
    if next_tier <= 1:
        return None

    last_interaction = (
        sorted(session.interactions, key=lambda i: i.created_at)[-1]
        if session.interactions
        else None
    )
    if not last_interaction:
        return None

    cooldown_secs = (
        assignment.tier2_cooldown if next_tier == 2 else assignment.tier3_cooldown
    )
    available_at = last_interaction.created_at + datetime.timedelta(seconds=cooldown_secs)

    if datetime.datetime.utcnow() < available_at:
        return available_at
    return None


@app.post("/api/hint", response_model=HintResponse)
async def request_hint(req: HintRequest, db: Session = Depends(get_db)):
    # Validate assignment exists
    assignment = db.query(Assignment).filter_by(id=req.assignment_id).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Metacognitive gate: hypothesis is required (enforced by schema, but check length)
    if len(req.hypothesis.strip()) < 5:
        raise HTTPException(
            status_code=422,
            detail="Please write a more detailed hypothesis about what you think is wrong.",
        )

    # Get or create session
    session = _get_or_create_session(db, req.student_id, req.assignment_id)

    # Determine next tier
    enabled_tiers = [int(t) for t in assignment.tiers_enabled.split(",")]
    next_tier = session.current_tier + 1
    if next_tier > max(enabled_tiers):
        raise HTTPException(
            status_code=400, detail="All available hint tiers have been used."
        )
    if next_tier not in enabled_tiers:
        # Skip disabled tiers
        while next_tier <= 3 and next_tier not in enabled_tiers:
            next_tier += 1
        if next_tier > 3:
            raise HTTPException(status_code=400, detail="No more tiers available.")

    # Check max hints
    total_interactions = len(session.interactions)
    if total_interactions >= assignment.max_hints_per_student:
        raise HTTPException(status_code=400, detail="Maximum hints reached for this assignment.")

    # Check cooldown
    available_at = _check_cooldown(session, next_tier, assignment)
    if available_at:
        raise HTTPException(
            status_code=429,
            detail={
                "type": "cooldown",
                "tier": next_tier,
                "available_at": available_at.isoformat() + "Z",
                "message": "Keep working on your code while the cooldown expires.",
            },
        )

    # Build prior hints for context
    prior_hints = [
        {"tier": i.tier, "hint": i.hint_response} for i in session.interactions
    ]

    # Generate hint via ARC LLM
    try:
        hint_text, was_filtered = await generate_hint(
            tier=next_tier,
            code=req.code,
            hypothesis=req.hypothesis,
            assignment_context=assignment.instructor_context,
            prior_hints=prior_hints if next_tier > 1 else None,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=502, detail=str(e))

    # Save interaction
    interaction = HintInteraction(
        session_id=session.id,
        tier=next_tier,
        student_code=req.code,
        hypothesis=req.hypothesis,
        hint_response=hint_text,
        was_filtered=1 if was_filtered else 0,
    )
    db.add(interaction)
    session.current_tier = next_tier
    db.commit()
    db.refresh(interaction)

    # Remaining tiers
    tiers_remaining = [t for t in enabled_tiers if t > next_tier]

    # Next tier cooldown
    next_available = None
    if tiers_remaining:
        next_t = tiers_remaining[0]
        cooldown = (
            assignment.tier2_cooldown if next_t == 2 else assignment.tier3_cooldown
        )
        next_available = interaction.created_at + datetime.timedelta(seconds=cooldown)

    return HintResponse(
        tier=next_tier,
        hint=hint_text,
        next_tier_available_at=next_available,
        tiers_remaining=tiers_remaining,
        session_id=session.id,
    )


@app.get("/api/session/{student_id}/{assignment_id}", response_model=SessionStatus)
async def get_session(student_id: str, assignment_id: int, db: Session = Depends(get_db)):
    session = (
        db.query(HintSession)
        .filter_by(student_id=student_id, assignment_id=assignment_id)
        .order_by(HintSession.created_at.desc())
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="No session found")

    assignment = db.query(Assignment).filter_by(id=assignment_id).first()
    available_at = _check_cooldown(session, session.current_tier + 1, assignment) if assignment else None

    return SessionStatus(
        session_id=session.id,
        current_tier=session.current_tier,
        next_tier_available_at=available_at,
        interactions=[
            {
                "tier": i.tier,
                "hint": i.hint_response,
                "hypothesis": i.hypothesis,
                "created_at": i.created_at.isoformat(),
            }
            for i in session.interactions
        ],
    )


# ──────────────────────────────────────────────
#  Assignment / instructor config endpoints
# ──────────────────────────────────────────────


@app.post("/api/assignments", response_model=AssignmentOut)
async def create_assignment(req: AssignmentCreate, db: Session = Depends(get_db)):
    assignment = Assignment(**req.model_dump())
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return assignment


@app.get("/api/assignments", response_model=list[AssignmentOut])
async def list_assignments(db: Session = Depends(get_db)):
    return db.query(Assignment).order_by(Assignment.created_at.desc()).all()


@app.get("/api/assignments/{assignment_id}", response_model=AssignmentOut)
async def get_assignment(assignment_id: int, db: Session = Depends(get_db)):
    assignment = db.query(Assignment).filter_by(id=assignment_id).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return assignment


# ──────────────────────────────────────────────
#  Instructor analytics (basic MVP)
# ──────────────────────────────────────────────


@app.get("/api/analytics/{assignment_id}")
async def get_analytics(assignment_id: int, db: Session = Depends(get_db)):
    sessions = (
        db.query(HintSession).filter_by(assignment_id=assignment_id).all()
    )

    per_student = []
    tier_counts = {1: 0, 2: 0, 3: 0}
    hypotheses = []

    for s in sessions:
        student_data = {
            "student_id": s.student_id,
            "current_tier": s.current_tier,
            "total_hints": len(s.interactions),
            "last_activity": max(
                (i.created_at for i in s.interactions), default=s.created_at
            ).isoformat(),
        }
        per_student.append(student_data)

        for i in s.interactions:
            tier_counts[i.tier] = tier_counts.get(i.tier, 0) + 1
            if i.hypothesis:
                hypotheses.append(
                    {"student_id": s.student_id, "tier": i.tier, "hypothesis": i.hypothesis}
                )

    return {
        "assignment_id": assignment_id,
        "total_sessions": len(sessions),
        "tier_counts": tier_counts,
        "per_student": per_student,
        "hypotheses": hypotheses,
    }


@app.get("/api/health")
async def health():
    return {"status": "ok", "version": "0.1.0"}


# ──────────────────────────────────────────────
#  Page-scan (extension) endpoint
# ──────────────────────────────────────────────


@app.post("/api/page-scan", response_model=PageScanResponse)
async def page_scan(req: PageScanRequest):
    """Scan raw page text, parse all programming questions, and pre-generate
    hints for every tier for every question.  Hints are returned to the client
    but are not revealed in the UI until the student requests them.
    """
    # Reset debug relay so last-scan always reflects the current call.
    debug_relay.reset()
    debug_relay.record(
        request_page_text_chars=len(req.page_text),
        request_student_id=req.student_id,
    )

    if len(req.page_text.strip()) < 50:
        raise HTTPException(
            status_code=422,
            detail="Page content is too short to analyse. Navigate to a page with a coding problem.",
        )

    # Step 1: extract questions
    try:
        raw_questions = await extract_questions(req.page_text)
    except RuntimeError as e:
        raise HTTPException(status_code=502, detail=str(e))

    if not raw_questions:
        return PageScanResponse(scan_id="none", questions=[])

    # Limit to 6 questions per scan
    raw_questions = raw_questions[:6]

    scan_id = uuid.uuid4().hex[:8]
    results = []

    # Step 2: for each question, pre-generate Tier 1 → 2 → 3 hints sequentially
    # so that each tier can use prior hints as context.
    for q in raw_questions:
        qid = hashlib.md5(q["title"].encode()).hexdigest()[:8]
        prior_hints: list[dict] = []
        tier_hints: dict[str, str] = {}

        for tier in [1, 2, 3]:
            # Hypothesis framing for pre-generation (no student code available yet)
            framing = (
                f"I want to understand the approach for this problem: {q['title']}. "
                "Help me think through it step by step."
            )
            try:
                hint_text, _ = await generate_hint(
                    tier=tier,
                    code="",  # no student code at scan time
                    hypothesis=framing,
                    assignment_context=q.get("description", ""),
                    prior_hints=prior_hints if tier > 1 else None,
                )
            except RuntimeError:
                hint_text = "Hint generation failed — please try again."

            tier_hints[str(tier)] = hint_text
            prior_hints.append({"tier": tier, "hint": hint_text})

        results.append(
            {
                "id": qid,
                "title": q["title"],
                "description": q["description"],
                "hints": tier_hints,
            }
        )

    return PageScanResponse(scan_id=scan_id, questions=results)


# ──────────────────────────────────────────────
#  Debug relay endpoint
# ──────────────────────────────────────────────


@app.get("/api/debug/last-scan")
async def debug_last_scan():
    """Return the full pipeline snapshot from the most recent /api/page-scan call.

    Contains:
      - The raw page text length & 600-char preview
      - The exact prompt sent to ARC
      - The raw LLM response (before any parsing)
      - Parse error (if any)
      - The final list of questions extracted
    """
    snap = debug_relay.snapshot()
    if not snap:
        return {"status": "no_scan_yet", "message": "No scan has been performed yet."}
    return {"status": "ok", **snap}
