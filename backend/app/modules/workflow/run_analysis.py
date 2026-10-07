"""M1.4 integration boundary between persisted incidents and the AI graph."""

from __future__ import annotations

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
from app.modules.incidents.repository import (
    claim_incident_for_analysis,
    finalize_incident_analysis,
    load_analysis_input,
)
from app.shared.enums import ActorType, AnalysisStatus, AuditAction

SessionFactory = Callable[[], Session]


def _provider_metadata() -> tuple[str, str]:
    """Return safe configured provider metadata for the analysis audit record."""
    return settings.LLM_PROVIDER, settings.LLM_MODEL or "default"


def run_analysis(incident_id: uuid.UUID, *, session_factory: SessionFactory = SessionLocal) -> bool:
    """Claim, analyze outside a transaction, then persist a terminal M1.4 result.

    Returns ``True`` only when this worker successfully claimed and finalized the
    incident.  A false result is a safe no-op caused by a competing worker,
    missing input, an exhausted attempt budget, or a stale final state.
    """
    # Phase A: a short transaction claims the work and records its start.
    claim_session = session_factory()
    try:
        claimed = claim_incident_for_analysis(
            claim_session,
            incident_id,
            max_attempts=settings.MAX_ANALYSIS_ATTEMPTS,
        )
        if not claimed:
            claim_session.rollback()
            return False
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
    except Exception:
        claim_session.rollback()
        raise
    finally:
        claim_session.close()

    # Phase B: obtain permitted input and perform the external call with no DB transaction held.
    input_session = session_factory()
    try:
        analysis_input = load_analysis_input(input_session, incident_id)
    finally:
        input_session.close()

    started = time.monotonic()
    if analysis_input is None:
        graph_result: dict[str, Any] = {
            "route": "failure",
            "error_code": "MISSING_REPORT",
            "input_snapshot": {"text_length": 0, "people_count": None, "suspicious_input": False},
        }
    else:
        description, people_count, location_text = analysis_input
        graph_result = dict(analyze_report(
            description=description,
            people_count=people_count,
            location_text=location_text,
        ))
    latency_ms = round((time.monotonic() - started) * 1000)

    # Phase C: guarded, short persistence transaction.  It cannot overwrite a moved incident.
    persist_session = session_factory()
    try:
        provider, model = _provider_metadata()
        input_snapshot = graph_result.get("input_snapshot", {})
        if not isinstance(input_snapshot, dict):
            input_snapshot = {}
        output = graph_result.get("output")
        succeeded = graph_result.get("route") == "success" and isinstance(output, dict)
        if succeeded:
            output = cast(dict[str, Any], output)
            finalized = finalize_incident_analysis(
                persist_session,
                incident_id=incident_id,
                hazard_types=list(output["hazard_types"]),
                urgency=str(output["urgency"]),
                risk_flags=list(output["risk_flags"]),
                required_resources=dict(output["required_resources"]),
                summary=str(output["summary"]),
                needs_manual_review=False,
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
        return True
    except Exception:
        persist_session.rollback()
        raise
    finally:
        persist_session.close()
