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
    *, description: str, people_count: int | None, location_text: str | None
) -> AnalysisGraphState:
    """Run the graph from plain permitted report fields and return plain state."""
    return cast(
        AnalysisGraphState,
        _default_graph().invoke(
            {
                "description": description,
                "people_count": people_count,
                "location_text": location_text,
            }
        ),
    )


__all__ = ["AnalysisOutput", "analyze_report"]
