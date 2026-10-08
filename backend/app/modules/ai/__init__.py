"""Database-independent public API for the AI analysis engine."""

from __future__ import annotations

from functools import lru_cache
from typing import cast

from langgraph.graph.state import CompiledStateGraph

from app.core.config import settings
from app.modules.ai.agents.analysis import AnalysisAgent
from app.modules.ai.graph import AnalysisGraphState, build_analysis_graph
from app.modules.ai.limiter import CircuitBreaker, LLMLimiter
from app.modules.ai.schemas import AnalysisOutput


@lru_cache(maxsize=1)
def _default_graph() -> CompiledStateGraph:
    """Build one protected analysis graph for this application process."""
    agent = AnalysisAgent(
        limiter=LLMLimiter(
            rpm=settings.LLM_RPM,
            max_concurrency=settings.LLM_MAX_CONCURRENCY,
        ),
        breaker=CircuitBreaker(),
    )
    return build_analysis_graph(agent)


def analyze_report(
    *,
    description: str,
    people_count: int | None,
    location_text: str | None,
    incident_latitude: float | None = None,
    incident_longitude: float | None = None,
    available_units: list[dict[str, object]] | None = None,
    available_hospitals: list[dict[str, object]] | None = None,
) -> AnalysisGraphState:
    """Run the graph from plain permitted report fields and return plain state."""
    return cast(
        AnalysisGraphState,
        _default_graph().invoke(
            {
                "description": description,
                "people_count": people_count,
                "location_text": location_text,
                "incident_latitude": incident_latitude if incident_latitude is not None else 0.0,
                "incident_longitude": incident_longitude if incident_longitude is not None else 0.0,
                "available_units": available_units or [],
                "available_hospitals": available_hospitals or [],
            }
        ),
    )


__all__ = ["AnalysisOutput", "analyze_report"]
