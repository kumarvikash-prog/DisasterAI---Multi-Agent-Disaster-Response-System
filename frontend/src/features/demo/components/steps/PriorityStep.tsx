import { useState } from "react";
import type { PriorityLevel } from "../../../../shared/domain/types";
import {
  formatLabel,
  selectDemoPriority,
  type DemoAction,
  type DemoState,
} from "../../engine/reducer";

const LEVELS: ReadonlyArray<PriorityLevel> = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const OVERRIDE_REASONS = [
  "Local knowledge",
  "Vulnerable site nearby",
  "Situation changing",
] as const;

export function PriorityStep({
  state,
  dispatch,
}: {
  state: DemoState;
  dispatch: (action: DemoAction) => void;
}) {
  const [pickLevel, setPickLevel] = useState<PriorityLevel | null>(
    state.triage.override?.level ?? null,
  );
  const [pickReason, setPickReason] = useState<string | null>(
    state.triage.override?.reason ?? null,
  );

  const pending = state.status === "PENDING_REVIEW";
  const notPending = !pending;
  const priority = selectDemoPriority(state);
  const cannotOverride = !pending || !pickLevel || !pickReason;

  const factors = [
    { label: "Hazard type", max: 35, points: priority.parts.hazard, color: "#0F1A33" },
    { label: "People affected", max: 30, points: priority.parts.people, color: "#2F49D1" },
    { label: "Urgency", max: 25, points: priority.parts.urgency, color: "#6C7CF0" },
    { label: "Risk flags", max: 10, points: priority.parts.risk, color: "#B86E00" },
  ];

  const peopleCount = state.triage.peopleCount;

  return (
    <div className="enter" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 14, flexWrap: "wrap" }}>
        <span
          style={{
            fontSize: 64,
            lineHeight: 1,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {priority.score}
        </span>
        <span
          style={{
            fontSize: 18,
            fontWeight: 600,
            color: priority.effectiveLevel === "CRITICAL" ? "#B42318" : "#1E2F8F",
          }}
        >
          {priority.effectiveLevel}
        </span>
        <span style={{ fontSize: 13, color: "#46526B" }}>
          {state.triage.override
            ? `Overridden by authority (computed ${priority.level}): ${state.triage.override.reason}`
            : "out of 100, computed"}
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {factors.map((f) => (
          <div key={f.label} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
              <span>{f.label}</span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                {f.points.toFixed(1)} of {f.max}
              </span>
            </div>
            <div
              aria-hidden="true"
              style={{ height: 10, borderRadius: 6, background: "#E6EAF3", overflow: "hidden" }}
            >
              <div
                className="bar"
                style={{
                  height: "100%",
                  width: `${Math.round((f.points / f.max) * 100)}%`,
                  background: f.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 15, flex: "1 1 140px" }}>People affected</h3>
        <button
          type="button"
          onClick={() =>
            dispatch({
              type: "EDIT_TRIAGE",
              patch: { peopleCount: Math.max(0, (peopleCount ?? 0) - 5) },
            })
          }
          disabled={notPending}
          aria-label="Five fewer people"
          style={{
            width: 44,
            height: 44,
            borderRadius: 8,
            border: "1.5px solid #0F1A33",
            background: "#FFFFFF",
            color: "#0F1A33",
            fontSize: 20,
          }}
        >
          −
        </button>
        <span style={{ minWidth: 90, textAlign: "center", fontSize: 18, fontWeight: 600 }}>
          {peopleCount === null ? "Unknown" : peopleCount}
        </span>
        <button
          type="button"
          onClick={() =>
            dispatch({
              type: "EDIT_TRIAGE",
              patch: { peopleCount: (peopleCount ?? 0) + 5 },
            })
          }
          disabled={notPending}
          aria-label="Five more people"
          style={{
            width: 44,
            height: 44,
            borderRadius: 8,
            border: "1.5px solid #0F1A33",
            background: "#FFFFFF",
            color: "#0F1A33",
            fontSize: 20,
          }}
        >
          +
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: "EDIT_TRIAGE", patch: { peopleCount: null } })}
          disabled={notPending}
          style={{
            minHeight: 44,
            padding: "0 14px",
            borderRadius: 8,
            border: "1.5px solid #8590AD",
            background: "#FFFFFF",
            color: "#0F1A33",
            fontSize: 14,
          }}
        >
          Unknown
        </button>
      </div>

      <div
        style={{
          background: "#F6F8FC",
          borderRadius: 14,
          padding: 18,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 15 }}>Override the level (a reason is required)</h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {LEVELS.map((lvl) => {
            const active = pickLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setPickLevel(lvl)}
                disabled={notPending}
                aria-pressed={active}
                style={{
                  minHeight: 44,
                  padding: "0 14px",
                  borderRadius: 8,
                  border: `1.5px solid ${active ? "#0F1A33" : "#8590AD"}`,
                  background: active ? "#0F1A33" : "#FFFFFF",
                  color: active ? "#FFFFFF" : "#0F1A33",
                  fontSize: 13,
                }}
              >
                {formatLabel(lvl)}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {OVERRIDE_REASONS.map((reason) => {
            const active = pickReason === reason;
            return (
              <button
                key={reason}
                type="button"
                onClick={() => setPickReason(reason)}
                disabled={notPending}
                aria-pressed={active}
                style={{
                  minHeight: 44,
                  padding: "0 14px",
                  borderRadius: 999,
                  border: `1.5px solid ${active ? "#0F1A33" : "#8590AD"}`,
                  background: active ? "#0F1A33" : "#FFFFFF",
                  color: active ? "#FFFFFF" : "#0F1A33",
                  fontSize: 13,
                }}
              >
                {reason}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => {
              if (!pickLevel || !pickReason) return;
              dispatch({
                type: "EDIT_TRIAGE",
                patch: { override: { level: pickLevel, reason: pickReason } },
              });
            }}
            disabled={cannotOverride}
            style={{
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 8,
              border: 0,
              background: cannotOverride ? "#6B7593" : "#0F1A33",
              color: "#FFFFFF",
              fontSize: 14,
              fontWeight: 500,
            }}
          >
            Apply override
          </button>

          {state.triage.override && (
            <button
              type="button"
              onClick={() => {
                setPickLevel(null);
                setPickReason(null);
                dispatch({ type: "EDIT_TRIAGE", patch: { override: null } });
              }}
              disabled={notPending}
              style={{
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 8,
                border: "1.5px solid #0F1A33",
                background: "#FFFFFF",
                color: "#0F1A33",
                fontSize: 14,
              }}
            >
              Remove override
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
