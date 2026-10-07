"""LLM smoke test — Phase 0 (§11.8 check 7).

Usage (with venv active):
    python scripts/llm_smoke.py

Loads settings from .env, builds the chat model, sends a synthetic report,
validates the response against AnalysisOutput, prints latency, and exits
non-zero on any failure.
"""

from __future__ import annotations

import json

# Must be called before importing app modules so .env is loaded
import os
import sys
import time
from pathlib import Path

# Add backend directory to sys.path so app can be imported directly
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://test:test@localhost/test_db")

from app.core.config import settings  # noqa: E402
from app.modules.ai.schemas import AnalysisOutput  # noqa: E402

_SYNTHETIC_REPORT = (
    "There is a large building fire on MG Road near the bus stand. "
    "About 30 people are trapped on the upper floors. Smoke is spreading fast."
)

_SYSTEM_PROMPT = (
    "You are a disaster analysis assistant. "
    "Respond ONLY with a valid JSON object matching this schema:\n"
    "{\n"
    '  "hazard_types": ["FIRE"],\n'
    '  "urgency": "HIGH",\n'
    '  "risk_flags": ["TRAPPED_PEOPLE", "INJURIES"],\n'
    '  "required_resources": '
    '{"ambulance": 2, "fire_truck": 3, "rescue_team": 2, "medical_team": 1},\n'
    '  "summary": "Short English summary, max 300 chars"\n'
    "}\n"
    "Allowed hazard_types: BUILDING_COLLAPSE, EARTHQUAKE, FIRE, "
    "FLOOD, LANDSLIDE, ROAD_ACCIDENT, OTHER\n"
    "Allowed urgency: LOW, MEDIUM, HIGH, CRITICAL\n"
    "Allowed risk_flags: TRAPPED_PEOPLE, INJURIES, FIRE_SPREADING, HAZMAT, STRUCTURAL_DAMAGE, "
    "CHILDREN_OR_ELDERLY, ROAD_BLOCKED\n"
    "Unit counts must be 0–10."
)


def main() -> None:
    if not settings.GOOGLE_API_KEY:
        print("ERROR: GOOGLE_API_KEY is not set in .env", file=sys.stderr)
        sys.exit(1)

    try:
        from langchain_google_genai import ChatGoogleGenerativeAI
    except ImportError:
        print("ERROR: langchain-google-genai not installed", file=sys.stderr)
        sys.exit(1)

    model_name = settings.LLM_MODEL or "gemini-1.5-flash"
    print(f"Provider : {settings.LLM_PROVIDER}")
    print(f"Model    : {model_name}")
    print(f"Report   : {_SYNTHETIC_REPORT[:80]}…")
    print()

    llm = ChatGoogleGenerativeAI(
        model=model_name,
        api_key=settings.GOOGLE_API_KEY,  # type: ignore[arg-type]
        temperature=0,
        timeout=settings.LLM_TIMEOUT_S,
    )

    from langchain_core.messages import HumanMessage, SystemMessage

    messages = [
        SystemMessage(content=_SYSTEM_PROMPT),
        HumanMessage(content=f"Report: {_SYNTHETIC_REPORT}"),
    ]

    t0 = time.perf_counter()
    response = llm.invoke(messages)
    latency_ms = round((time.perf_counter() - t0) * 1000)

    raw_content = response.content if hasattr(response, "content") else str(response)
    print(f"Raw response ({latency_ms} ms):")
    print(raw_content)
    print()

    # Strip markdown code fences if the model wraps output
    text = str(raw_content).strip()
    if text.startswith("```"):
        text = "\n".join(text.split("\n")[1:])
    if text.endswith("```"):
        text = text.rsplit("```", 1)[0]
    text = text.strip()

    try:
        parsed_dict = json.loads(text)
        output = AnalysisOutput.model_validate(parsed_dict)
    except Exception as exc:
        print(f"FAIL — could not parse/validate AnalysisOutput: {exc}", file=sys.stderr)
        sys.exit(1)

    print("Validated AnalysisOutput:")
    print(f"  hazard_types      : {output.hazard_types}")
    print(f"  urgency           : {output.urgency}")
    print(f"  risk_flags        : {output.risk_flags}")
    print(f"  required_resources: {output.required_resources}")
    print(f"  summary           : {output.summary}")
    print()
    print(f"PASS  latency={latency_ms} ms")


if __name__ == "__main__":
    main()
