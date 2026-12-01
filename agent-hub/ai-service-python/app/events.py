"""RabbitMQ consumer: keeps a live competency profile per agent from .NET integration events.

Events arrive on the `agenthub.events` topic exchange (routing key = event type).
If RABBITMQ_URL is not set, the consumer is disabled and the service runs request/response only.
"""

import asyncio
import json
import logging
import os
from collections import defaultdict
from datetime import UTC, datetime

log = logging.getLogger("ai-service.events")

EXCHANGE = "agenthub.events"
QUEUE = "ai-service.competency"


class CompetencyStore:
    """In-memory competency scores (0-100). Swap for Redis/PostgreSQL when running multiple replicas."""

    def __init__(self) -> None:
        self.scores: dict[str, dict[str, float]] = defaultdict(dict)
        self.updated_at: dict[str, str] = {}
        self.events_seen = 0

    def apply(self, event_type: str, payload: dict) -> None:
        self.events_seen += 1
        now = datetime.now(UTC).isoformat()
        match event_type:
            case "CoachingEvaluated":
                agent = str(payload.get("agentId"))
                for k, v in (payload.get("criteriaScores") or {}).items():
                    prev = self.scores[agent].get(k)
                    # exponential smoothing so one evaluation does not dominate the profile
                    self.scores[agent][k] = round(v if prev is None else prev * 0.6 + v * 0.4, 1)
                self.updated_at[agent] = now
            case "TrainingCompleted":
                agent, comp = str(payload.get("userId")), payload.get("competency")
                if comp:
                    base = self.scores[agent].get(comp, 70.0)
                    bump = 5 if payload.get("quizScore", 0) >= 90 else 3
                    self.scores[agent][comp] = min(100.0, round(base + bump, 1))
                    self.updated_at[agent] = now

    def profile(self, agent_id: str) -> dict:
        return {"agent_id": agent_id, "scores": self.scores.get(agent_id, {}), "updated_at": self.updated_at.get(agent_id)}


store = CompetencyStore()


async def consume(stop: asyncio.Event) -> None:
    url = os.getenv("RABBITMQ_URL")
    if not url:
        log.info("RABBITMQ_URL not set — event consumer disabled")
        return
    import aio_pika  # optional dependency at runtime

    while not stop.is_set():
        try:
            connection = await aio_pika.connect_robust(url)
            async with connection:
                channel = await connection.channel()
                exchange = await channel.declare_exchange(EXCHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
                queue = await channel.declare_queue(QUEUE, durable=True)
                await queue.bind(exchange, routing_key="#")
                log.info("Consuming %s from %s", QUEUE, EXCHANGE)
                async with queue.iterator() as it:
                    async for message in it:
                        async with message.process():
                            try:
                                store.apply(message.type or message.routing_key or "", json.loads(message.body))
                            except Exception:  # never poison the queue
                                log.exception("Failed to process event")
                        if stop.is_set():
                            break
        except Exception as exc:
            log.warning("RabbitMQ unavailable (%s); retrying in 5s", exc)
            await asyncio.sleep(5)
