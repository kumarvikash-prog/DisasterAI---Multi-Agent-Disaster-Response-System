"""Provider-neutral chat model construction for the AI analysis engine."""

from __future__ import annotations

import logging
from collections import deque
from collections.abc import Iterable
from typing import Any, Protocol, cast, runtime_checkable

from app.core.config import settings
from app.modules.ai.schemas import AnalysisOutput, ResourceCounts
from app.shared.enums import HazardType, Urgency

logger = logging.getLogger(__name__)


@runtime_checkable
class StructuredChatModel(Protocol):
    """The small LangChain-compatible surface used by the analysis agent."""

    def invoke(self, prompt: str) -> object: ...


class FakeProviderError(RuntimeError):
    """Deterministic provider failure used by offline tests."""

    def __init__(
        self, message: str = "provider failure", *, status_code: int | None = None
    ) -> None:
        super().__init__(message)
        self.status_code = status_code


class FakeChatModel:
    """A deterministic, network-free structured chat model for tests.

    Each queued item is returned (or raised when it is an exception) on the
    next invocation.  When its queue is exhausted, it returns ``default``.
    """

    def __init__(self, responses: Iterable[object] = (), *, default: object | None = None) -> None:
        self._responses = deque(responses)
        self.default = default if default is not None else _default_output()
        self.calls = 0
        self.prompts: list[str] = []

    def with_structured_output(self, schema: type[AnalysisOutput]) -> FakeChatModel:
        del schema
        return self

    def invoke(self, prompt: str) -> object:
        self.calls += 1
        self.prompts.append(prompt)
        response = self._responses.popleft() if self._responses else self.default
        if isinstance(response, BaseException):
            raise response
        return response


def _default_output() -> AnalysisOutput:
    return AnalysisOutput(
        hazard_types=[HazardType.OTHER],
        urgency=Urgency.LOW,
        risk_flags=[],
        required_resources=ResourceCounts(ambulance=0, fire_truck=0, rescue_team=0, medical_team=0),
        summary="Report requires authority review.",
    )


def get_chat_model() -> StructuredChatModel:
    """Create the configured model with deterministic structured output.

    ``fake`` is intentionally available only as a no-network fallback for
    local tests. Real provider integrations are supplied by LangChain.
    """
    provider = settings.LLM_PROVIDER.lower()
    logger.info(
        "ai_provider_initialization_started",
        extra={
            "event": "ai_provider_initialization_started",
            "provider": provider,
            "model": settings.LLM_MODEL,
            "timeout_s": settings.LLM_TIMEOUT_S,
            "api_key_configured": (
                bool(settings.GOOGLE_API_KEY) if provider == "google_genai" else None
            ),
        },
    )
    if provider == "fake":
        return FakeChatModel()
    if provider not in {"google_genai", "openai"}:
        raise ValueError(f"Unsupported LLM_PROVIDER: {settings.LLM_PROVIDER!r}")
    if not settings.LLM_MODEL:
        raise ValueError("LLM_MODEL must be configured for a real provider")
    if provider == "google_genai" and not settings.GOOGLE_API_KEY:
        raise ValueError("GOOGLE_API_KEY must be configured for LLM_PROVIDER='google_genai'")

    from langchain.chat_models import init_chat_model

    kwargs: dict[str, Any] = {
        "model_provider": provider,
        "temperature": 0,
        "timeout": settings.LLM_TIMEOUT_S,
    }
    # Explicitly pass the configured key. Depending only on provider-specific
    # environment discovery made deployment failures opaque.
    if provider == "google_genai":
        kwargs["api_key"] = settings.GOOGLE_API_KEY
    try:
        model = init_chat_model(settings.LLM_MODEL, **kwargs)
    except Exception as exc:
        logger.exception(
            "ai_provider_initialization_failed",
            extra={
                "event": "ai_provider_initialization_failed",
                "provider": provider,
                "model": settings.LLM_MODEL,
                "exception_type": type(exc).__name__,
            },
        )
        raise
    logger.info(
        "ai_provider_initialization_completed",
        extra={
            "event": "ai_provider_initialization_completed",
            "provider": provider,
            "model": settings.LLM_MODEL,
        },
    )
    # `langchain-google-genai==2.0.1` corrupts nested enum lists while converting
    # Pydantic tools and prints the converted schema to stdout.  That causes Gemini
    # to receive incomplete constraints and return output our strict contract must
    # reject.  Use JSON-text generation here; AnalysisAgent validates the complete
    # response with AnalysisOutput before it can leave the AI boundary.
    return cast(StructuredChatModel, model)
