import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


class Assignment(Base):
    __tablename__ = "assignments"

    id = Column(Integer, primary_key=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, default="")
    instructor_context = Column(Text, default="")  # extra context for LLM prompts
    max_hints_per_student = Column(Integer, default=10)
    tier2_cooldown = Column(Integer, default=300)
    tier3_cooldown = Column(Integer, default=480)
    tiers_enabled = Column(String(10), default="1,2,3")  # comma-separated enabled tiers
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    sessions = relationship("HintSession", back_populates="assignment")


class HintSession(Base):
    __tablename__ = "hint_sessions"

    id = Column(Integer, primary_key=True)
    student_id = Column(String(100), nullable=False)
    assignment_id = Column(Integer, ForeignKey("assignments.id"), nullable=False)
    current_tier = Column(Integer, default=0)  # 0 = no hint yet
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    assignment = relationship("Assignment", back_populates="sessions")
    interactions = relationship(
        "HintInteraction", back_populates="session", order_by="HintInteraction.created_at"
    )


class HintInteraction(Base):
    __tablename__ = "hint_interactions"

    id = Column(Integer, primary_key=True)
    session_id = Column(Integer, ForeignKey("hint_sessions.id"), nullable=False)
    tier = Column(Integer, nullable=False)
    student_code = Column(Text, nullable=False)
    hypothesis = Column(Text, default="")
    hint_response = Column(Text, nullable=False)
    was_filtered = Column(Integer, default=0)  # 1 if output filter triggered
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    session = relationship("HintSession", back_populates="interactions")
