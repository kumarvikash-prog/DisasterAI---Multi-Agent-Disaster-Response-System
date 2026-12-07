import { useId } from "react";
import { RESOURCE_ORDER, type Plan, type ResourceKey } from "../../../shared/domain/allocation";
import { mapCitizenView } from "../content";
import { DEMO_BUSY_UNIT_IDS, DEMO_HOSPITALS, DEMO_UNITS } from "../engine/scenario";
import type { DemoState } from "../engine/reducer";

const RESOURCE_PLURAL: Record<ResourceKey, string> = {
  ambulance: "Ambulances",
  fire_truck: "Fire trucks",
  rescue_team: "Rescue teams",
  medical_team: "Medical teams",
};

function projectLng(lng: number): number {
  return Math.round(((lng - 77.385) / 0.07) * 520);
}

function projectLat(lat: number): number {
  return Math.round(((23.285 - lat) / 0.045) * 340);
}

export function SideBoard({ state, plan }: { state: DemoState; plan: Plan }) {
  const maskId = useId();
  const pending = state.status === "PENDING_REVIEW";
  const dispatched = state.status === "DISPATCHED";
  const resolved = state.status === "RESOLVED";

  const liveIds = dispatched || resolved ? state.assignedUnitIds : plan.units.map((u) => u.id);
  const showRoutes = (pending && state.step >= 3) || dispatched;

  const routesPath = showRoutes
    ? liveIds
        .map((id) => {
          const unit = DEMO_UNITS.find((u) => u.id === id);
          if (!unit) return "";
          return `M${projectLng(unit.lng)} ${projectLat(unit.lat)}L204 134`;
        })
        .join("")
    : "";

  const hosp = plan.hospital ? DEMO_HOSPITALS.find((h) => h.id === plan.hospital?.id) : null;
  const hospitalRoutePath =
    showRoutes && state.step >= 4 && hosp
      ? `M204 134Q${Math.round((204 + projectLng(hosp.lng)) / 2)} ${
          Math.round((134 + projectLat(hosp.lat)) / 2) - 40
        } ${projectLng(hosp.lng)} ${projectLat(hosp.lat)}`
      : "";

  const mapLabel = `Synthetic map of the incident. ${
    routesPath ? `Lines connect ${liveIds.join(", ")} to the site.` : "No units are drawn yet."
  }`;

  const citizen = mapCitizenView(state.status, state.rejectReason);

  const blocked = new Set<string>([
    ...DEMO_BUSY_UNIT_IDS,
    ...state.takenUnitIds,
    ...state.assignedUnitIds,
  ]);

  return (
    <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 20 }}>
      <section
        aria-label="Map"
        style={{
          background: "#FFFFFF",
          borderRadius: 20,
          padding: 10,
          boxShadow: "0 24px 44px -28px rgba(30,47,143,0.45)",
        }}
      >
        <svg
          viewBox="0 0 520 340"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: 12,
            background: "#EAF2FB",
          }}
          role="img"
          aria-label={mapLabel}
        >
          {routesPath && (
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="520" height="340">
                <path
                  key={`${state.step}-${liveIds.join("-")}`}
                  className="side-route-draw"
                  pathLength={1}
                  strokeDasharray="1 1"
                  d={routesPath}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="8"
                />
              </mask>
            </defs>
          )}
          <g fill="none" stroke="#C3D6EE" strokeWidth="1">
            <path d="M-10 50C70 20 130 80 210 56S350 0 430 36 500 70 540 60" />
            <path d="M-10 82C70 54 140 114 220 88S356 36 436 72 500 104 540 92" />
            <path d="M-10 118C80 94 130 144 218 124S360 76 440 110 504 138 540 130" />
            <path d="M-10 232C60 206 150 254 230 232S370 192 450 228 510 250 540 242" />
            <path d="M-10 268C70 246 150 290 236 268S366 230 446 264 510 288 540 280" />
            <path d="M-10 306C70 286 160 324 240 304S376 270 456 302 512 322 540 316" />
          </g>
          {routesPath && (
            <g mask={dispatched ? undefined : `url(#${maskId})`}>
              <path
                d={routesPath}
                fill="none"
                stroke="#2F49D1"
                strokeWidth="3"
                strokeDasharray="7 6"
                opacity={dispatched ? 0.22 : 1}
              />
            </g>
          )}
          {dispatched && routesPath && (
            <path
              className="route-live"
              pathLength={1}
              d={routesPath}
              fill="none"
              stroke="#2F49D1"
              strokeWidth="3"
            />
          )}
          {hospitalRoutePath && (
            <path
              d={hospitalRoutePath}
              fill="none"
              stroke="#0F1A33"
              strokeWidth="2"
              strokeDasharray="2 5"
            />
          )}
          <g fill="#2F49D1" stroke="#FFFFFF" strokeWidth="2">
            <circle cx="111" cy="151" r="9" />
            <circle cx="483" cy="38" r="9" />
          </g>
          <g fill="#0F1A33" stroke="#FFFFFF" strokeWidth="2">
            <rect x="196" y="181" width="18" height="18" rx="4" />
            <rect x="236" y="112" width="18" height="18" rx="4" />
          </g>
          {!resolved && state.status !== "REJECTED" && (
            <circle
              className="demo-side-ripple"
              cx="204"
              cy="134"
              r="14"
              fill="none"
              stroke="#B42318"
              strokeWidth="1.5"
              style={{ transformOrigin: "204px 134px" }}
            />
          )}
          <circle cx="204" cy="134" r="26" fill="#B42318" fillOpacity="0.14" />
          <circle cx="204" cy="134" r="8" fill="#B42318" stroke="#FFFFFF" strokeWidth="2.5" />
          <g
            className="landing-mono"
            fontSize="13"
            fill="#0F1A33"
            stroke="#EAF2FB"
            strokeWidth="4"
            paintOrder="stroke"
          >
            <text x="150" y="108">Incident</text>
            <text x="86" y="177">FS-A</text>
            <text x="448" y="66">FS-B</text>
            <text x="262" y="114">Railway</text>
            <text x="188" y="220">Central</text>
          </g>
        </svg>
        <div
          style={{
            display: "flex",
            gap: "6px 16px",
            flexWrap: "wrap",
            padding: "12px 8px 6px",
            fontSize: 12,
            color: "#46526B",
          }}
        >
          <span>■ Hospital</span>
          <span style={{ color: "#2F49D1" }}>● Fire station</span>
          <span>
            {dispatched ? "Solid line: dispatched" : "Dashed line: planned, straight-line"}
          </span>
        </div>
      </section>

      <section
        aria-label="Citizen view"
        style={{
          background: "#DDEFFA",
          borderRadius: 20,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 14 }}>What the citizen sees right now</h3>
        <div
          className={`cz-${state.status}`}
          aria-live="polite"
          style={{ background: "#FFFFFF", borderRadius: 14, padding: "16px 18px" }}
        >
          <div style={{ fontSize: 20, fontWeight: 600 }}>{citizen.title}</div>
          <div style={{ fontSize: 13, color: "#46526B", marginTop: 4, lineHeight: 1.5 }}>
            {citizen.note}
          </div>
        </div>
        <div style={{ fontSize: 12, color: "#33405C" }}>
          Never shown to citizens: score, AI analysis, units or hospital.
        </div>
      </section>

      <section
        aria-label="Resource pool"
        style={{
          background: "#FFFFFF",
          border: "1px solid #DCE2EE",
          borderRadius: 20,
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <h3 style={{ margin: 0, fontSize: 14 }}>Resource pool, live</h3>
        {RESOURCE_ORDER.map((type) => {
          const allOfType = DEMO_UNITS.filter((u) => u.type === type);
          const total = allOfType.length;
          const free = allOfType.filter((u) => !blocked.has(u.id)).length;
          const need =
            (pending ? state.triage.required[type] : 0) +
            (type === "ambulance" && state.takenUnitIds.length === 0 ? 1 : 0);
          const isShort = need > free;

          return (
            <div key={type} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  fontSize: 13,
                }}
              >
                <span style={{ fontWeight: 600 }}>{RESOURCE_PLURAL[type]}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>
                  {free} free · {total - free} assigned
                </span>
              </div>
              <div
                aria-hidden="true"
                style={{
                  height: 8,
                  borderRadius: 6,
                  background: "#C9D1E2",
                  overflow: "hidden",
                }}
              >
                <div
                  className="bar"
                  style={{
                    height: "100%",
                    width: `${Math.round((free / total) * 100)}%`,
                    background: "#2F49D1",
                  }}
                />
              </div>
              <div style={{ fontSize: 12, color: isShort ? "#B42318" : "#46526B" }}>
                {need > 0
                  ? `${need} needed by pending incidents${isShort ? " (short)" : ""}`
                  : "No pending demand"}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
