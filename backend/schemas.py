from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel


# --- Request schemas ---


class HintRequest(BaseModel):
    student_id: str
    assignment_id: int
    code: str
    hypothesis: str  # required — metacognitive gate


class AssignmentCreate(BaseModel):
    name: str
    description: str = ""
    instructor_context: str = ""
    max_hints_per_student: int = 10
    tier2_cooldown: int = 300
    tier3_cooldown: int = 480
    tiers_enabled: str = "1,2,3"


class PageScanRequest(BaseModel):
    page_text: str
    student_id: str


class ScannedQuestion(BaseModel):
    id: str
    title: str
    description: str
    hints: dict  # {"1": hint_text, "2": hint_text, "3": hint_text}


class PageScanResponse(BaseModel):
    scan_id: str
    questions: list[ScannedQuestion]


# --- Response schemas ---


class HintResponse(BaseModel):
    tier: int
    hint: str
    next_tier_available_at: Optional[datetime] = None
    tiers_remaining: list[int]
    session_id: int


class SessionStatus(BaseModel):
    session_id: int
    current_tier: int
    next_tier_available_at: Optional[datetime] = None
    interactions: list[dict]


class AssignmentOut(BaseModel):
    id: int
    name: str
    description: str
    instructor_context: str
    max_hints_per_student: int
    tier2_cooldown: int
    tier3_cooldown: int
    tiers_enabled: str
    created_at: datetime

    model_config = {"from_attributes": True}
