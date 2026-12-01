"""Agent Hub — Smart Analytics & Coaching Engine (FastAPI)."""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import coaching, events, nlp
from .schemas import (
    EvaluationAnalysis,
    EvaluationAnalysisRequest,
    ModerationRequest,
    ModerationResult,
    NextBestAction,
    NextBestActionRequest,
    SummarizeRequest,
    SummarizeResult,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    stop = asyncio.Event()
    task = asyncio.create_task(events.consume(stop))
    yield
    stop.set()
    task.cancel()


app = FastAPI(title="Agent Hub AI Coaching Service", version="1.0.0", lifespan=lifespan)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "events_seen": events.store.events_seen}


@app.post("/v1/coaching/analyze", response_model=EvaluationAnalysis)
async def analyze(req: EvaluationAnalysisRequest) -> EvaluationAnalysis:
    """Quality evaluation → weak criteria, recommended micro-trainings and a draft development note."""
    return coaching.analyze_evaluation(req)


@app.post("/v1/coaching/next-best-actions", response_model=list[NextBestAction])
async def next_best_actions(req: NextBestActionRequest) -> list[NextBestAction]:
    """KPI trend + quality gaps → prioritised, rewarded action cards for the agent cockpit."""
    return coaching.next_best_actions(req)


@app.post("/v1/nlp/moderate", response_model=ModerationResult)
async def moderate(req: ModerationRequest) -> ModerationResult:
    return nlp.moderate(req.text)


@app.post("/v1/nlp/summarize", response_model=SummarizeResult)
async def summarize(req: SummarizeRequest) -> SummarizeResult:
    return SummarizeResult(summary=nlp.summarize(req.text, req.max_sentences), sentiment=nlp.sentiment(req.text))


@app.get("/v1/competency/{agent_id}")
async def competency(agent_id: str) -> dict:
    """Live competency profile maintained from RabbitMQ events (CoachingEvaluated, TrainingCompleted)."""
    return events.store.profile(agent_id)
