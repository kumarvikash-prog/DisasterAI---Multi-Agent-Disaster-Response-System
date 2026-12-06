import {
  RESOURCE_ORDER,
  type Plan,
  type ResourceKey,
} from "../../../../shared/domain/allocation";
import { etaMinutes } from "../../../../shared/domain/geo";
import { DEMO_BUSY_UNIT_IDS, DEMO_UNITS } from "../../engine/scenario";
import type { DemoAction, DemoState } from "../../engine/reducer";

const NAMES: Record<ResourceKey, { singular: string; plural: string }> = {
  ambulance: { singular: "Ambulance", plural: "Ambulances" },
  fire_truck: { singular: "Fire truck", plural: "Fire trucks" },
  rescue_team: { singular: "Rescue team", plural: "Rescue teams" },
  medical_team: { singular: "Medical team", plural: "Medical teams" },
};

export function ResourcesStep({
  state,
  plan,
  dispatch,
}: {
  state: DemoState;
  plan: Plan;
  dispatch: (action: DemoAction) => void;
}) {
  const pending = state.status === "PENDING_REVIEW";
  const notPending = !pending;
  const dispatchedOrResolved = state.status === "DISPATCHED" || state.status === "RESOLVED";
  const blocked = new Set([...DEMO_BUSY_UNIT_IDS, ...state.takenUnitIds]);

  const setCount = (key: ResourceKey, next: number) => {
    const clamped = Math.max(0, Math.min(10, next));
    if (clamped === state.triage.required[key]) return;
    dispatch({
      type: "EDIT_TRIAGE",
      patch: {
        required: {
          ...state.triage.required,
          [key]: clamped,
        },
      },
    });
  };

  const shortfallParts = RESOURCE_ORDER.flatMap((key) => {
    const missing = plan.shortfall[key];
    if (!missing) return [];
    const label = NAMES[key].singular.toLowerCase();
    return [`${missing} ${label}${missing > 1 ? "s" : ""} not available`];
  });

  return (
    <div className="enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {RESOURCE_ORDER.map((key) => {
          const availableCount = DEMO_UNITS.filter(
            (u) => u.type === key && !blocked.has(u.id),
          ).length;
          const value = state.triage.required[key];

          return (
            <div
              key={key}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 0",
                borderBottom: "1px solid #E6EAF3",
                flexWrap: "wrap",
              }}
            >
              <div style={{ flex: "1 1 150px" }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{NAMES[key].plural}</div>
                <div style={{ fontSize: 12, color: "#46526B" }}>{availableCount} available</div>
              </div>
              <button
                type="button"
                onClick={() => setCount(key, value - 1)}
                disabled={notPending}
                aria-label={`One fewer ${NAMES[key].singular.toLowerCase()}`}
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
              <span
                style={{
                  minWidth: 36,
                  textAlign: "center",
                  fontSize: 22,
                  fontWeight: 600,
                }}
              >
                {value}
              </span>
              <button
                type="button"
                onClick={() => setCount(key, value + 1)}
                disabled={notPending}
                aria-label={`One more ${NAMES[key].singular.toLowerCase()}`}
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
            </div>
          );
        })}
      </div>

      <h3 style={{ margin: 0, fontSize: 15 }}>
        {dispatchedOrResolved
          ? "Plan as approved (locked)"
          : `Recommended plan: ${plan.units.length} ${plan.units.length === 1 ? "unit" : "units"}`}
      </h3>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {plan.units.map((u) => (
          <div
            key={u.id}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "6px 14px",
              alignItems: "center",
              background: "#F6F8FC",
              borderRadius: 10,
              padding: "12px 16px",
              fontSize: 14,
            }}
          >
            <span className="landing-mono" style={{ fontWeight: 500 }}>
              {u.id}
            </span>
            <span style={{ flex: "1 1 160px", color: "#46526B" }}>
              {NAMES[u.type].singular} · {u.base}
            </span>
            <span style={{ fontWeight: 600 }}>{u.rawDistanceKm.toFixed(1)} km</span>
            <span style={{ color: "#46526B" }}>
              about {etaMinutes(u.rawDistanceKm)} min (estimated)
            </span>
          </div>
        ))}
      </div>

      {pending && shortfallParts.length > 0 && (
        <div
          role="alert"
          className="enter"
          style={{
            background: "#F9E0B8",
            borderRadius: 10,
            padding: "14px 16px",
            fontSize: 14,
            lineHeight: 1.5,
          }}
        >
          <strong>Shortfall:</strong> {shortfallParts.join(", ")}. You can still dispatch the rest.
        </div>
      )}

      {pending && plan.units.length === 0 && (
        <div
          style={{
            border: "1.5px dashed #8590AD",
            borderRadius: 10,
            padding: 18,
            fontSize: 14,
          }}
        >
          No units in the plan. Add at least one unit, or reject the report at step 6.
        </div>
      )}
    </div>
  );
}
