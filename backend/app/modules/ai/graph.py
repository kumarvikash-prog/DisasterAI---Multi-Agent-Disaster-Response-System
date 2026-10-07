"""The database-free LangGraph wrapper around the analysis agent."""

from __future__ import annotations

from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph

from app.modules.ai.agents.analysis import AnalysisAgent, AnalysisInput


class AnalysisGraphState(TypedDict, total=False):
    description: str
    people_count: int | None
    location_text: str | None
    output: dict[str, object]
    error_code: str
    input_snapshot: dict[str, int | bool | None]
    route: Literal["success", "failure"]


def build_analysis_graph(agent: AnalysisAgent) -> CompiledStateGraph:
    """Build START → analysis → (success | failure) → END without persistence."""

    def analysis_node(state: AnalysisGraphState) -> AnalysisGraphState:
        result = agent.analyze(
            AnalysisInput(
                description=state["description"],
                people_count=state.get("people_count"),
                location_text=state.get("location_text"),
            )
        )
        update: AnalysisGraphState = {
            "input_snapshot": result.input_snapshot,
            "route": "success" if result.succeeded else "failure",
        }
        if result.output is not None:
            update["output"] = result.output.model_dump(mode="json")
        if result.error_code is not None:
            update["error_code"] = result.error_code
        return update

    def route(state: AnalysisGraphState) -> Literal["success", "failure"]:
        return state["route"]

    graph = StateGraph(AnalysisGraphState)
    graph.add_node("analysis", analysis_node)
    graph.add_edge(START, "analysis")
    graph.add_conditional_edges("analysis", route, {"success": END, "failure": END})
    return graph.compile()
