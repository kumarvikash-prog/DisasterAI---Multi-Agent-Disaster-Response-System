import type { HazardType, RiskFlag, Urgency } from "../../../../shared/domain/types";
import { DEMO_AI_SUMMARY } from "../../engine/scenario";
import { formatLabel, type DemoAction, type DemoState } from "../../engine/reducer";

const ALL_HAZARDS: ReadonlyArray<HazardType> = [
  "BUILDING_COLLAPSE",
  "FIRE",
  "EARTHQUAKE",
  "FLOOD",
  "LANDSLIDE",
  "ROAD_ACCIDENT",
  "OTHER",
];

const ALL_URGENCIES: ReadonlyArray<Urgency> = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

const ALL_RISK_FLAGS: ReadonlyArray<RiskFlag> = [
  "TRAPPED_PEOPLE",
  "INJURIES",
  "FIRE_SPREADING",
  "HAZMAT",
  "STRUCTURAL_DAMAGE",
  "CHILDREN_OR_ELDERLY",
  "ROAD_BLOCKED",
];

function toggleItem<T>(list: ReadonlyArray<T>, value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

export function AnalysisStep({
  state,
  dispatch,
}: {
  state: DemoState;
  dispatch: (action: DemoAction) => void;
}) {
  const analyzing = state.status === "ANALYZING";
  const analyzed = state.status !== "SUBMITTED" && state.status !== "ANALYZING";
  const notPending = state.status !== "PENDING_REVIEW";

  return (
    <div className="enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {analyzing && (
        <div
          role="status"
          style={{ display: "flex", flexDirection: "column", gap: 14, padding: "24px 0" }}
        >
          <div style={{ fontSize: 18, fontWeight: 600 }}>Reading the report…</div>
          <div
            style={{
              height: 8,
              borderRadius: 8,
              background: "#E6EAF3",
              overflow: "hidden",
            }}
          >
            <div className="pulse" style={{ width: "40%", height: "100%", background: "#2F49D1" }} />
          </div>
        </div>
      )}

      {analyzed && (
        <div className="analysis-stagger" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {state.aiOutcome === "ok" ? (
            <div style={{ background: "#F6F8FC", borderRadius: 14, padding: 18 }}>
              <div style={{ fontSize: 12, color: "#46526B" }}>AI summary</div>
              <p style={{ margin: "6px 0 0", lineHeight: 1.6 }}>{DEMO_AI_SUMMARY}</p>
            </div>
          ) : (
            <div
              role="alert"
              className="enter"
              style={{
                background: "#FDECEA",
                border: "1.5px solid #B42318",
                borderRadius: 14,
                padding: 18,
                lineHeight: 1.6,
              }}
            >
              <strong>AI analysis failed (provider timed out).</strong>
              <br />
              The report is not lost. It is marked for manual review: choose the hazards yourself
              and a standard unit count is filled in. You can also retry.
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Hazards</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {ALL_HAZARDS.map((h) => {
                const active = state.triage.hazards.includes(h);
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() =>
                      dispatch({
                        type: "EDIT_TRIAGE",
                        patch: { hazards: toggleItem(state.triage.hazards, h) },
                      })
                    }
                    disabled={notPending}
                    aria-pressed={active}
                    style={{
                      minHeight: 44,
                      padding: "0 16px",
                      borderRadius: 999,
                      border: `1.5px solid ${active ? "#0F1A33" : "#8590AD"}`,
                      background: active ? "#0F1A33" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#0F1A33",
                      fontSize: 14,
                      fontWeight: 500,
                    }}
                  >
                    {formatLabel(h)}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Urgency</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {ALL_URGENCIES.map((u) => {
                const active = state.triage.urgency === u;
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => dispatch({ type: "EDIT_TRIAGE", patch: { urgency: u } })}
                    disabled={notPending}
                    aria-pressed={active}
                    style={{
                      minHeight: 44,
                      padding: "0 16px",
                      borderRadius: 8,
                      border: `1.5px solid ${active ? "#0F1A33" : "#8590AD"}`,
                      background: active ? "#0F1A33" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#0F1A33",
                      fontSize: 14,
                      fontWeight: 500,
                    }}
                  >
                    {formatLabel(u)}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Risk flags</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {ALL_RISK_FLAGS.map((flag) => {
                const active = state.triage.riskFlags.includes(flag);
                return (
                  <button
                    key={flag}
                    type="button"
                    onClick={() =>
                      dispatch({
                        type: "EDIT_TRIAGE",
                        patch: { riskFlags: toggleItem(state.triage.riskFlags, flag) },
                      })
                    }
                    disabled={notPending}
                    aria-pressed={active}
                    style={{
                      minHeight: 44,
                      padding: "0 16px",
                      borderRadius: 999,
                      border: `1.5px solid ${active ? "#0F1A33" : "#8590AD"}`,
                      background: active ? "#0F1A33" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#0F1A33",
                      fontSize: 14,
                      fontWeight: 500,
                    }}
                  >
                    {formatLabel(flag)}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => dispatch({ type: "TOGGLE_AI_FAILURE" })}
            disabled={notPending}
            style={{
              alignSelf: "flex-start",
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 8,
              border: "1.5px dashed #46526B",
              background: "#FFFFFF",
              color: "#0F1A33",
              fontSize: 14,
            }}
          >
            {state.aiOutcome === "ok" ? "Simulate an AI failure" : "Retry AI analysis"}
          </button>
        </div>
      )}
    </div>
  );
}
