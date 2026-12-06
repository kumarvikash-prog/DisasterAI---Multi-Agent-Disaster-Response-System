import { RESOURCE_ORDER, type ResourceKey } from "../../../../shared/domain/allocation";
import { etaMinutes, haversineKm } from "../../../../shared/domain/geo";
import type { DialogRequest } from "../ConfirmDialog";
import { selectFreeUnitsByType, type DemoState } from "../../engine/reducer";
import { DEMO_INCIDENT_SITE, DEMO_UNITS } from "../../engine/scenario";

const SINGULAR_NAMES: Record<ResourceKey, string> = {
  ambulance: "Ambulance",
  fire_truck: "Fire truck",
  rescue_team: "Rescue team",
  medical_team: "Medical team",
};

export function ManageUnitsStep({
  state,
  onAskDialog,
}: {
  state: DemoState;
  onAskDialog: (dialog: DialogRequest) => void;
}) {
  const dispatched = state.status === "DISPATCHED";
  const resolved = state.status === "RESOLVED";
  const cannotRelease = !dispatched || state.assignedUnitIds.length <= 1;

  const assignedTitle = dispatched
    ? `Assigned now: ${state.assignedUnitIds.length}`
    : `No units are assigned. ${
        resolved ? "The incident is resolved." : "Approve the incident first."
      }`;

  return (
    <div className="enter" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        style={{
          background: "#F9E0B8",
          borderRadius: 10,
          padding: "14px 16px",
          fontSize: 14,
          lineHeight: 1.55,
        }}
      >
        <strong>Planned extension.</strong> The current Phase 1 plan releases units only when an
        incident is resolved. Releasing, adding and replacing after approval show how that would
        work.
      </div>

      <h3 style={{ margin: 0, fontSize: 15 }}>{assignedTitle}</h3>

      {state.assignedUnitIds.map((id) => {
        const unit = DEMO_UNITS.find((u) => u.id === id);
        if (!unit) return null;
        const distKm = haversineKm(DEMO_INCIDENT_SITE, { lat: unit.lat, lng: unit.lng });
        const alt = selectFreeUnitsByType(state, unit.type)[0] ?? null;
        const noSwap = !dispatched || !alt;

        return (
          <div
            key={id}
            className="row-in"
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px 12px",
              alignItems: "center",
              background: "#F6F8FC",
              borderRadius: 12,
              padding: "12px 16px",
            }}
          >
            <div style={{ flex: "1 1 180px" }}>
              <div className="landing-mono" style={{ fontWeight: 500 }}>
                {unit.id}
              </div>
              <div style={{ fontSize: 12, color: "#46526B" }}>
                {SINGULAR_NAMES[unit.type]} · {unit.base} · {distKm.toFixed(1)} km · about{" "}
                {etaMinutes(distKm)} min (estimated)
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!alt) return;
                onAskDialog({
                  kind: "swap",
                  value: unit.id,
                  otherId: alt.id,
                  title: `Replace ${unit.id} with ${alt.id}?`,
                  body: `${alt.id} is the nearest free ${SINGULAR_NAMES[
                    unit.type
                  ].toLowerCase()}, ${alt.distanceKm.toFixed(1)} km away. ${
                    unit.id
                  } returns to the pool.`,
                  confirmLabel: "Confirm replacement",
                });
              }}
              disabled={noSwap}
              aria-label={`Replace ${unit.id}`}
              style={{
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 8,
                border: `1.5px solid ${alt && dispatched ? "#0F1A33" : "#C9D1E2"}`,
                background: "#FFFFFF",
                color: alt && dispatched ? "#0F1A33" : "#5C6784",
                fontSize: 14,
              }}
            >
              Replace
            </button>
            <button
              type="button"
              onClick={() =>
                onAskDialog({
                  kind: "release",
                  value: unit.id,
                  title: `Release ${unit.id}?`,
                  body: "It becomes available to other incidents immediately.",
                  confirmLabel: "Confirm release",
                })
              }
              disabled={cannotRelease}
              aria-label={`Release ${unit.id}`}
              style={{
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 8,
                border: `1.5px solid ${cannotRelease ? "#C9D1E2" : "#B42318"}`,
                background: "#FFFFFF",
                color: cannotRelease ? "#5C6784" : "#B42318",
                fontSize: 14,
              }}
            >
              Release
            </button>
          </div>
        );
      })}

      {dispatched && state.assignedUnitIds.length <= 1 && (
        <div style={{ fontSize: 13, color: "#46526B" }}>
          A dispatched incident keeps at least one unit. To free the last one, resolve the
          incident.
        </div>
      )}

      <h3 style={{ margin: "4px 0 0", fontSize: 15 }}>Send one more</h3>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 8,
        }}
      >
        {RESOURCE_ORDER.map((type) => {
          const nearest = selectFreeUnitsByType(state, type)[0] ?? null;
          const off = !dispatched || !nearest;
          return (
            <button
              key={type}
              type="button"
              onClick={() => {
                if (!nearest) return;
                onAskDialog({
                  kind: "add",
                  value: nearest.id,
                  title: `Send ${nearest.id} as well?`,
                  body: `${SINGULAR_NAMES[type]} from ${nearest.base}, about ${etaMinutes(
                    nearest.distanceKm,
                  )} min away (estimated).`,
                  confirmLabel: "Confirm and send",
                });
              }}
              disabled={off}
              style={{
                textAlign: "left",
                minHeight: 64,
                padding: "10px 14px",
                borderRadius: 10,
                border: `1.5px solid ${off ? "#C9D1E2" : "#2F49D1"}`,
                background: "#FFFFFF",
                color: off ? "#5C6784" : "#0F1A33",
              }}
            >
              <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>
                + {SINGULAR_NAMES[type]}
              </span>
              <span style={{ display: "block", fontSize: 12, marginTop: 3 }}>
                {nearest ? `${nearest.id} · ${nearest.distanceKm.toFixed(1)} km` : "None free"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
