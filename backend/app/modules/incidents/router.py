"""Reports router — POST /reports, GET /reports/mine, GET /reports/{id}.

Citizen-facing endpoints for submitting and tracking disaster reports.
"""

from __future__ import annotations

import logging
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Depends, Header, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_session
from app.core.deps import require_citizen
from app.core.rate_limit import RateLimiter
from app.modules.auth.errors import RateLimitedError
from app.modules.incidents.schemas import ReportCreate, ReportResponse
from app.modules.incidents.service import get_citizen_report, list_citizen_reports
from app.modules.workflow.run_analysis import run_analysis
from app.modules.workflow.submit_report import submit_report_workflow

router = APIRouter()
logger = logging.getLogger(__name__)

# In-memory sliding-window rate limiter (5 submissions per hour per user)
_report_limiter = RateLimiter(
    max_calls=settings.REPORT_RATE_LIMIT_PER_HOUR,
    window_seconds=3600,
)


@router.post(
    "",
    response_model=ReportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a citizen emergency report",
)
def submit_report(
    payload: ReportCreate,
    background_tasks: BackgroundTasks,
    user: Annotated[Any, Depends(require_citizen)],
    db: Annotated[Session, Depends(get_session)],
    idempotency_key: Annotated[
        uuid.UUID,
        Header(alias="Idempotency-Key", description="Unique UUID per submission attempt"),
    ],
) -> ReportResponse:
    """Submit an emergency report idempotently within an atomic transaction.

    Enforces:
    - CITIZEN role requirement
    - Sliding window rate limit (5/hour per citizen)
    - Valid Idempotency-Key UUID header
    - CSRF fetch header (via middleware)
    - 100 KiB max payload (via middleware)
    """
    key = f"user:{user.id}"
    if not _report_limiter.allow(key):
        raise RateLimitedError(retry_after=_report_limiter.retry_after(key))

    response = submit_report_workflow(
        db,
        user=user,
        data=payload,
        idempotency_key=idempotency_key,
    )
    # The workflow committed before returning, so the worker can safely read the incident.
    background_tasks.add_task(run_analysis, response.incident_id)
    logger.info(
        "analysis_task_scheduled",
        extra={"event": "analysis_task_scheduled", "incident_id": str(response.incident_id)},
    )
    return response


@router.get(
    "/mine",
    response_model=list[ReportResponse],
    summary="List all reports submitted by the authenticated citizen",
)
def list_my_reports(
    user: Annotated[Any, Depends(require_citizen)],
    db: Annotated[Session, Depends(get_session)],
) -> list[ReportResponse]:
    """Retrieve all emergency reports submitted by the calling citizen, newest first."""
    return list_citizen_reports(db, user_id=user.id)


@router.get(
    "/{id}",
    response_model=ReportResponse,
    summary="Get report details by report ID",
)
def get_report(
    id: uuid.UUID,
    user: Annotated[Any, Depends(require_citizen)],
    db: Annotated[Session, Depends(get_session)],
) -> ReportResponse:
    """Retrieve a single emergency report.

    Returns 404 if the report does not exist or belongs to another user.
    """
    return get_citizen_report(db, report_id=id, user_id=user.id)
