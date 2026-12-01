"""Pydantic v2 contracts shared with the .NET backend (snake_case JSON)."""

from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class TrainingCandidate(BaseModel):
    id: UUID
    title: str
    competency: str
    duration_minutes: int = 3
    xp_reward: int = 50


class WeakArea(BaseModel):
    competency: str
    score: int
    gap: int


class EvaluationAnalysisRequest(BaseModel):
    agent_name: str
    criteria_scores: dict[str, int]
    development_areas: str = ""
    catalog: list[TrainingCandidate] = Field(default_factory=list)
    exclude_training_ids: list[UUID] = Field(default_factory=list)


class EvaluationAnalysis(BaseModel):
    weak_areas: list[WeakArea]
    recommended_training_ids: list[UUID]
    draft_suggestion: str
    source: str = "python-ai"


class KpiPoint(BaseModel):
    date: date
    fcr: float
    nps: int
    aht_seconds: int
    quality_score: int


class NextBestActionRequest(BaseModel):
    agent_name: str
    kpi_history: list[KpiPoint] = Field(default_factory=list)
    targets: dict[str, float] = Field(default_factory=dict)
    weak_areas: list[WeakArea] = Field(default_factory=list)
    pending_trainings: list[TrainingCandidate] = Field(default_factory=list)


class NextBestAction(BaseModel):
    title: str
    body: str
    priority: Literal["high", "medium", "low"]
    xp: int
    action_type: str | None = None
    action_id: UUID | None = None


class ModerationRequest(BaseModel):
    text: str = Field(max_length=5000)


class ModerationResult(BaseModel):
    decision: Literal["allow", "flag", "block"]
    reason: str | None = None
    sentiment: float


class SummarizeRequest(BaseModel):
    text: str = Field(max_length=20000)
    max_sentences: int = Field(default=2, ge=1, le=10)


class SummarizeResult(BaseModel):
    summary: str
    sentiment: float
