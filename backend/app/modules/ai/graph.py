"""Database-free LangGraph pipeline: AI analysis then deterministic M1.5 triage."""

from __future__ import annotations

from typing import Literal, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph

from app.modules.ai.agents.analysis import AnalysisAgent, AnalysisInput
from app.modules.triage import (
    AvailableHospital,
    AvailableUnit,
    RecommendationSource,
    TriageInput,
    build_recommendation,
)
from app.shared.enums import ResourceType


class UnitSnapshot(TypedDict):
    id: str
    type: str
    call_sign: str
    latitude: float
    longitude: float
    is_available: bool


class HospitalSnapshot(TypedDict):
    id: str
    name: str
    latitude: float
    longitude: float
    available_beds: int


class AnalysisGraphState(TypedDict, total=False):
    description: str
    people_count: int | None
    location_text: str | None
    incident_latitude: float
    incident_longitude: float
    available_units: list[UnitSnapshot]
    available_hospitals: list[HospitalSnapshot]
    output: dict[str, object]
    error_code: str
    input_snapshot: dict[str, int | bool | None]
    triage: dict[str, object]
    route: Literal["success", "failure"]


def _units_from_snapshot(values: list[UnitSnapshot]) -> list[AvailableUnit]:
    """Convert serializable workflow snapshots into pure domain values."""
    units: list[AvailableUnit] = []
    for value in values:
        try:
            units.append(
                AvailableUnit(
                    id=value["id"],
                    type=ResourceType(value["type"]),
                    call_sign=value["call_sign"],
                    latitude=value["latitude"],
                    longitude=value["longitude"],
                    is_available=value["is_available"],
                )
            )
        except (KeyError, TypeError, ValueError):
            continue
    return units


def _hospitals_from_snapshot(values: list[HospitalSnapshot]) -> list[AvailableHospital]:
    """Convert serializable hospital snapshots into pure domain values."""
    hospitals: list[AvailableHospital] = []
    for value in values:
        try:
            hospitals.append(
                AvailableHospital(
                    id=value["id"],
                    name=value["name"],
                    latitude=value["latitude"],
                    longitude=value["longitude"],
                    available_beds=value["available_beds"],
                )
            )
        except (KeyError, TypeError):
            continue
    return hospitals


def build_analysis_graph(agent: AnalysisAgent) -> CompiledStateGraph:
    """Build START → analysis → priority/allocation → END without persistence."""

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

    def triage_node(state: AnalysisGraphState) -> AnalysisGraphState:
        output = state["output"]
        required = output.get("required_resources", {})
        hazards = output.get("hazard_types", [])
        risks = output.get("risk_flags", [])
        urgency = output.get("urgency")
        if (
            not isinstance(required, dict)
            or not isinstance(hazards, list)
            or not isinstance(risks, list)
        ):
            return {"route": "failure", "error_code": "INVALID_OUTPUT"}
        recommendation = build_recommendation(
            TriageInput(
                latitude=state.get("incident_latitude", 0.0),
                longitude=state.get("incident_longitude", 0.0),
                people_count=state.get("people_count"),
                hazard_types=hazards,
                urgency=urgency if isinstance(urgency, str) else None,
                risk_flags=risks,
                required_resources=required,
            ),
            _units_from_snapshot(state.get("available_units", [])),
            _hospitals_from_snapshot(state.get("available_hospitals", [])),
            source=RecommendationSource.AI,
        )
        return {
            "triage": {
                "priority_score": recommendation.priority_score,
                "priority_level": recommendation.priority_level.value,
                "effective_priority_level": recommendation.effective_priority_level.value,
                "requested_resources": recommendation.requested_resources,
                "selected_units": recommendation.selected_units,
                "shortfalls": recommendation.shortfalls,
                "warnings": recommendation.warnings,
                "hospital": recommendation.hospital,
                "rationale": recommendation.rationale,
                "source": recommendation.source.value,
            }
        }

    def route(state: AnalysisGraphState) -> Literal["success", "failure"]:
        return state["route"]

    graph = StateGraph(AnalysisGraphState)
    graph.add_node("analysis", analysis_node)
    graph.add_node("deterministic_triage", triage_node)
    graph.add_edge(START, "analysis")
    graph.add_conditional_edges(
        "analysis", route, {"success": "deterministic_triage", "failure": END}
    )
    graph.add_edge("deterministic_triage", END)
    return graph.compile()
