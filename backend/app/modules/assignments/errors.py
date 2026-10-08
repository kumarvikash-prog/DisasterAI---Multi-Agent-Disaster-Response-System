"""Domain errors for dispatch approval."""

from __future__ import annotations

from app.core.errors import AppError, ConflictError


class EmptyPlanError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="EMPTY_PLAN",
            http_status=422,
            message="The active recommendation has no units to dispatch.",
        )


class StaleRecommendationError(ConflictError):
    def __init__(self) -> None:
        super().__init__(
            code="STALE_RECOMMENDATION",
            message="The recommendation is no longer active. Refresh and try again.",
        )


class UnitsUnavailableError(ConflictError):
    def __init__(self, call_signs: list[str]) -> None:
        super().__init__(
            code="UNITS_UNAVAILABLE",
            message="One or more recommended units are no longer available.",
        )
        self.details = {"unavailable_resources": call_signs}
