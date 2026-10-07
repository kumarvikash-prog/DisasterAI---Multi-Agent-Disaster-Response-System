"""Database-independent analysis agent for untrusted citizen report text."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

from pydantic import ValidationError

from app.modules.ai.limiter import CircuitBreaker, LLMLimiter
from app.modules.ai.llm import FakeProviderError, StructuredChatModel, get_chat_model
from app.modules.ai.schemas import AnalysisOutput

PROMPT_VERSION = "analysis_v1"
_CONTROL_CHARACTERS = re.compile(r"[\x00-\x1f\x7f]")
_INJECTION_PATTERNS = (
    re.compile(r"\bignore\s+(?:all\s+)?previous\s+instructions?\b", re.IGNORECASE),
    re.compile(r"\b(?:system|developer)\s+prompt\b", re.IGNORECASE),
    re.compile(r"\b(?:disregard|override)\s+(?:the\s+)?instructions?\b", re.IGNORECASE),
)


@dataclass(frozen=True)
class AnalysisInput:
    """Minimum report data required by the model; contains no identity fields."""

    description: str
    people_count: int | None = None
    location_text: str | None = None


@dataclass(frozen=True)
class SanitizedReport:
    text: str
    suspicious_input: bool


@dataclass(frozen=True)
class AnalysisResult:
    """Plain result consumed later by the workflow layer."""

    output: AnalysisOutput | None
    error_code: str | None
    input_snapshot: dict[str, int | bool | None]

    @property
    def succeeded(self) -> bool:
        return self.output is not None


def sanitize_report_text(text: str) -> SanitizedReport:
    """Trim and cap untrusted text while preserving Unicode report content."""
    clean = _CONTROL_CHARACTERS.sub("", text).strip()[:2000]
    suspicious = any(pattern.search(clean) is not None for pattern in _INJECTION_PATTERNS)
    return SanitizedReport(text=clean, suspicious_input=suspicious)


def _prompt_for(report: SanitizedReport, analysis_input: AnalysisInput) -> str:
    template = (
        Path(__file__).resolve().parents[1] / "prompts" / f"{PROMPT_VERSION}.md"
    ).read_text(encoding="utf-8")
    people_count = (
        "unknown" if analysis_input.people_count is None else str(analysis_input.people_count)
    )
    location_text = analysis_input.location_text or "unknown"
    return template.format(
        report_text=report.text,
        people_count=people_count,
        location_text=location_text,
    )


def _coerce_output(response: object) -> AnalysisOutput:
    if isinstance(response, AnalysisOutput):
        return response
    if isinstance(response, str):
        return AnalysisOutput.model_validate_json(response)
    if isinstance(response, dict):
        return AnalysisOutput.model_validate(response)
    content = getattr(response, "content", None)
    if isinstance(content, str):
        return AnalysisOutput.model_validate_json(content)
    if isinstance(content, dict):
        return AnalysisOutput.model_validate(content)
    raise ValueError("provider returned an unsupported response shape")


def _provider_error_code(exc: Exception) -> str:
    if isinstance(exc, TimeoutError):
        return "TIMEOUT"
    if isinstance(exc, FakeProviderError) and exc.status_code == 429:
        return "RATE_LIMITED"
    status_code = getattr(exc, "status_code", None)
    if status_code == 429:
        return "RATE_LIMITED"
    return "PROVIDER_ERROR"


class AnalysisAgent:
    """Runs one structured model analysis, with bounded retries and guardrails."""

    def __init__(
        self,
        *,
        model: StructuredChatModel | None = None,
        limiter: LLMLimiter,
        breaker: CircuitBreaker,
        provider_retries: int = 2,
        validation_retries: int = 1,
    ) -> None:
        self._model = model or get_chat_model()
        self._limiter = limiter
        self._breaker = breaker
        self._provider_retries = provider_retries
        self._validation_retries = validation_retries

    def analyze(self, analysis_input: AnalysisInput) -> AnalysisResult:
        report = sanitize_report_text(analysis_input.description)
        snapshot: dict[str, int | bool | None] = {
            "text_length": len(report.text),
            "people_count": analysis_input.people_count,
            "suspicious_input": report.suspicious_input,
        }
        if not self._breaker.allow_request():
            return AnalysisResult(None, "CIRCUIT_OPEN", snapshot)

        prompt = _prompt_for(report, analysis_input)
        validation_attempts = 0
        provider_attempts = 0
        while True:
            try:
                with self._limiter.slot():
                    response = self._model.invoke(prompt)
                output = _coerce_output(response)
            except ValidationError:
                validation_attempts += 1
                if validation_attempts <= self._validation_retries:
                    continue
                return AnalysisResult(None, "INVALID_OUTPUT", snapshot)
            except (json.JSONDecodeError, ValueError):
                validation_attempts += 1
                if validation_attempts <= self._validation_retries:
                    continue
                return AnalysisResult(None, "INVALID_OUTPUT", snapshot)
            except Exception as exc:  # Provider SDK exception details are never logged here.
                self._breaker.record_failure()
                provider_attempts += 1
                error_code = _provider_error_code(exc)
                if provider_attempts <= self._provider_retries and self._breaker.allow_request():
                    continue
                return AnalysisResult(None, error_code, snapshot)
            else:
                self._breaker.record_success()
                return AnalysisResult(output, None, snapshot)
