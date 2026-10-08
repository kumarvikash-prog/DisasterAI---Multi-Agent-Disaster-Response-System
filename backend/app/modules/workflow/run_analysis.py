"""M1.4 integration boundary between persisted incidents and the AI graph."""

from __future__ import annotations

import logging
import time
import uuid
from collections.abc import Callable
from typing import Any, cast

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import SessionLocal
from app.modules.ai import analyze_report
from app.modules.ai.agents.analysis import PROMPT_VERSION
from app.modules.ai.models import AIAnalysis
from app.modules.audit.service import record_audit
from app.modules.hospitals.repository import list_hospitals
from app.modules.incidents.repository import (
    claim_incident_for_analysis,
    finalize_incident_analysis,
    get_incident_by_id,
    load_analysis_input,
)
from app.modules.recommendations.repository import create_recommendation
from app.modules.resources.repository import list_resources
from app.modules.triage import (
    AvailableHospital,
    AvailableUnit,
    RecommendationSource,
    TriageInput,
    build_recommendation,
)
from app.shared.enums import ActorType, AnalysisStatus, AuditAction, ResourceStatus, ResourceType

SessionFactory = Callable[[], Session]
logger = logging.getLogger(__name__)


def _provider_metadata() -> tuple[str, str]:
    """Return safe configured provider metadata for the analysis audit record."""
    return settings.LLM_PROVIDER, settings.LLM_MODEL or "default"


def _unit_snapshot(unit: Any) -> dict[str, object]:
    return {
        "id": str(unit.id),
        "type": unit.type,
        "call_sign": unit.call_sign,
        "latitude": unit.home_latitude,
        "longitude": unit.home_longitude,
        "is_available": unit.status == ResourceStatus.AVAILABLE.value,
    }


def _hospital_snapshot(hospital: Any) -> dict[str, object]:
    return {
        "id": str(hospital.id),
        "name": hospital.name,
        "latitude": hospital.latitude,
        "longitude": hospital.longitude,
        "available_beds": hospital.available_beds,
    }


def _fallback_triage(
    *,
    output: dict[str, Any],
    incident_latitude: float,
    incident_longitude: float,
    people_count: int | None,
    unit_snapshot: list[dict[str, object]],
    hospital_snapshot: list[dict[str, object]],
) -> dict[str, object]:
    """Compatibility path for a mocked/pre-M1.5 graph result in offline tests."""
    units = [
        AvailableUnit(
            id=str(item["id"]),
            type=ResourceType(str(item["type"])),
            call_sign=str(item["call_sign"]),
            latitude=cast(float, item["latitude"]),
            longitude=cast(float, item["longitude"]),
            is_available=bool(item["is_available"]),
        )
        for item in unit_snapshot
    ]
    hospitals = [
        AvailableHospital(
            id=str(item["id"]),
            name=str(item["name"]),
            latitude=cast(float, item["latitude"]),
            longitude=cast(float, item["longitude"]),
            available_beds=cast(int, item["available_beds"]),
        )
        for item in hospital_snapshot
    ]
    recommendation = build_recommendation(
        TriageInput(
            latitude=incident_latitude,
            longitude=incident_longitude,
            people_count=people_count,
            hazard_types=cast(list[str], output["hazard_types"]),
            urgency=cast(str | None, output.get("urgency")),
            risk_flags=cast(list[str], output.get("risk_flags", [])),
            required_resources=cast(dict[str, int], output.get("required_resources", {})),
        ),
        units,
        hospitals,
        source=RecommendationSource.AI,
    )
    return {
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


def run_analysis(incident_id: uuid.UUID, *, session_factory: SessionFactory = SessionLocal) -> bool:
    """Claim, analyze outside a transaction, then persist a terminal M1.4 result.

    Returns ``True`` only when this worker successfully claimed and finalized the
    incident.  A false result is a safe no-op caused by a competing worker,
    missing input, an exhausted attempt budget, or a stale final state.
    """
    logger.info(
        "analysis_run_entered",
        extra={"event": "analysis_run_entered", "incident_id": str(incident_id)},
    )
    # Phase A: a short transaction claims the work and records its start.
    claim_session = session_factory()
    try:
        claimed = claim_incident_for_analysis(
            claim_session,
            incident_id,
            max_attempts=settings.MAX_ANALYSIS_ATTEMPTS,
        )
        if not claimed:
            logger.info(
                "analysis_claim_not_acquired",
                extra={"event": "analysis_claim_not_acquired", "incident_id": str(incident_id)},
            )
            claim_session.rollback()
            return False
        logger.info(
            "analysis_claim_acquired",
            extra={"event": "analysis_claim_acquired", "incident_id": str(incident_id)},
        )
        record_audit(
            claim_session,
            actor_type=ActorType.SYSTEM,
            action=AuditAction.ANALYSIS_STARTED,
            entity_type="incident",
            entity_id=incident_id,
            incident_id=incident_id,
            details={"attempt_started": True},
        )
        claim_session.commit()
        logger.info(
            "analysis_claim_persisted",
            extra={"event": "analysis_claim_persisted", "incident_id": str(incident_id)},
        )
    except Exception:
        logger.exception(
            "analysis_claim_failed",
            extra={"event": "analysis_claim_failed", "incident_id": str(incident_id)},
        )
        claim_session.rollback()
        raise
    finally:
        claim_session.close()

    # Phase B: obtain permitted input and perform the external call with no DB transaction held.
    input_session = session_factory()
    try:
        analysis_input = load_analysis_input(input_session, incident_id)
        incident = get_incident_by_id(input_session, incident_id)
        unit_snapshot = [_unit_snapshot(unit) for unit in list_resources(input_session)]
        hospital_snapshot = [
            _hospital_snapshot(hospital) for hospital in list_hospitals(input_session)
        ]
    finally:
        input_session.close()
    logger.info(
        "analysis_input_loaded",
        extra={
            "event": "analysis_input_loaded",
            "incident_id": str(incident_id),
            "input_found": analysis_input is not None,
        },
    )

    started = time.monotonic()
    if analysis_input is None or incident is None:
        graph_result: dict[str, Any] = {
            "route": "failure",
            "error_code": "MISSING_REPORT",
            "input_snapshot": {"text_length": 0, "people_count": None, "suspicious_input": False},
        }
    else:
        description, people_count, location_text = analysis_input
        logger.info(
            "analysis_graph_started",
            extra={"event": "analysis_graph_started", "incident_id": str(incident_id)},
        )
        try:
            graph_result = dict(
                analyze_report(
                    description=description,
                    people_count=people_count,
                    location_text=location_text,
                    incident_latitude=incident.latitude,
                    incident_longitude=incident.longitude,
                    available_units=unit_snapshot,
                    available_hospitals=hospital_snapshot,
                )
            )
        except Exception as exc:
            # Graph construction/provider initialization errors previously escaped
            # after the claim commit and left an incident stale until the sweep.
            logger.exception(
                "analysis_graph_failed",
                extra={
                    "event": "analysis_graph_failed",
                    "incident_id": str(incident_id),
                    "exception_type": type(exc).__name__,
                },
            )
            graph_result = {
                "route": "failure",
                "error_code": "AI_INITIALIZATION_FAILED",
                "input_snapshot": {
                    "text_length": len(description),
                    "people_count": people_count,
                    "suspicious_input": False,
                },
            }
    latency_ms = round((time.monotonic() - started) * 1000)
    logger.info(
        "analysis_graph_completed",
        extra={
            "event": "analysis_graph_completed",
            "incident_id": str(incident_id),
            "route": graph_result.get("route"),
            "error_code": graph_result.get("error_code"),
            "latency_ms": latency_ms,
        },
    )

    # Phase C: guarded, short persistence transaction.  It cannot overwrite a moved incident.
    assert incident is not None
    persist_session = session_factory()
    try:
        logger.info(
            "analysis_persistence_started",
            extra={"event": "analysis_persistence_started", "incident_id": str(incident_id)},
        )
        provider, model = _provider_metadata()
        input_snapshot = graph_result.get("input_snapshot", {})
        if not isinstance(input_snapshot, dict):
            input_snapshot = {}
        output = graph_result.get("output")
        succeeded = graph_result.get("route") == "success" and isinstance(output, dict)
        triage: dict[str, object] | None = None
        if succeeded:
            candidate = graph_result.get("triage")
            triage = (
                candidate
                if isinstance(candidate, dict)
                else _fallback_triage(
                    output=cast(dict[str, Any], output),
                    incident_latitude=incident.latitude,
                    incident_longitude=incident.longitude,
                    people_count=people_count,
                    unit_snapshot=unit_snapshot,
                    hospital_snapshot=hospital_snapshot,
                )
            )
            required_keys = {
                "priority_score",
                "priority_level",
                "requested_resources",
                "selected_units",
                "shortfalls",
                "warnings",
                "rationale",
                "source",
            }
            if not required_keys.issubset(triage):
                succeeded = False
                graph_result["error_code"] = "INVALID_TRIAGE_RESULT"
        if succeeded:
            output = cast(dict[str, Any], output)
            assert triage is not None
            finalized = finalize_incident_analysis(
                persist_session,
                incident_id=incident_id,
                hazard_types=list(output["hazard_types"]),
                urgency=str(output["urgency"]),
                risk_flags=list(output["risk_flags"]),
                required_resources=dict(output["required_resources"]),
                summary=str(output["summary"]),
                needs_manual_review=False,
                priority_score=cast(int, triage["priority_score"]),
                priority_level=str(triage["priority_level"]),
            )
            analysis_status = AnalysisStatus.SUCCESS
            error_code: str | None = None
            audit_action = AuditAction.ANALYSIS_COMPLETED
        else:
            finalized = finalize_incident_analysis(
                persist_session,
                incident_id=incident_id,
                hazard_types=None,
                urgency=None,
                risk_flags=None,
                required_resources=None,
                summary=None,
                needs_manual_review=True,
            )
            analysis_status = AnalysisStatus.FAILED
            error_code = str(graph_result.get("error_code") or "ANALYSIS_FAILED")
            audit_action = AuditAction.ANALYSIS_FAILED
        if not finalized:
            logger.warning(
                "analysis_persistence_state_conflict",
                extra={
                    "event": "analysis_persistence_state_conflict",
                    "incident_id": str(incident_id),
                },
            )
            persist_session.rollback()
            return False

        analysis = AIAnalysis(
            incident_id=incident_id,
            status=analysis_status.value,
            provider=provider,
            model=model,
            prompt_version=PROMPT_VERSION,
            input_snapshot=input_snapshot,
            output=output if succeeded else None,
            error_code=error_code,
            latency_ms=latency_ms,
        )
        persist_session.add(analysis)
        if succeeded:
            assert triage is not None
            recommendation = create_recommendation(
                persist_session,
                incident_id=incident_id,
                plan={
                    "selected_units": triage["selected_units"],
                    "shortfalls": triage["shortfalls"],
                    "warnings": triage["warnings"],
                    "hospital": triage.get("hospital"),
                    "effective_priority_level": triage["effective_priority_level"],
                },
                requested=cast(dict[str, Any], triage["requested_resources"]),
                rationale=str(triage["rationale"]),
                source=str(triage["source"]),
            )
            record_audit(
                persist_session,
                actor_type=ActorType.SYSTEM,
                action=AuditAction.PRIORITY_COMPUTED,
                entity_type="incident",
                entity_id=incident_id,
                incident_id=incident_id,
                details={
                    "priority_score": triage["priority_score"],
                    "priority_level": triage["priority_level"],
                },
            )
            record_audit(
                persist_session,
                actor_type=ActorType.SYSTEM,
                action=AuditAction.RECOMMENDATION_CREATED,
                entity_type="recommendation",
                entity_id=recommendation.id,
                incident_id=incident_id,
                details={"source": triage["source"], "warnings": triage["warnings"]},
            )
        record_audit(
            persist_session,
            actor_type=ActorType.AI if succeeded else ActorType.SYSTEM,
            action=audit_action,
            entity_type="incident",
            entity_id=incident_id,
            incident_id=incident_id,
            details={
                "analysis_status": analysis_status.value,
                "provider": provider,
                "model": model,
                "latency_ms": latency_ms,
                "error_code": error_code,
                "suspicious_input": input_snapshot.get("suspicious_input"),
            },
        )
        persist_session.commit()
        logger.info(
            "analysis_persistence_completed",
            extra={
                "event": "analysis_persistence_completed",
                "incident_id": str(incident_id),
                "final_status": "PENDING_REVIEW",
                "analysis_status": analysis_status.value,
                "error_code": error_code,
            },
        )
        return True
    except Exception:
        logger.exception(
            "analysis_persistence_failed",
            extra={"event": "analysis_persistence_failed", "incident_id": str(incident_id)},
        )
        persist_session.rollback()
        raise
    finally:
        persist_session.close()
