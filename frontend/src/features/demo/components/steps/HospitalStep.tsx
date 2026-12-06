import type { Plan } from "../../../../shared/domain/allocation";
import { haversineKm } from "../../../../shared/domain/geo";
import { DEMO_HOSPITALS, DEMO_INCIDENT_SITE } from "../../engine/scenario";
import type { DemoAction, DemoState } from "../../engine/reducer";

export function HospitalStep({
  state,
  plan,
  dispatch,
}: {
  state: DemoState;
  plan: Plan;
  dispatch: (action: DemoAction) => void;
}) {
  const pending = state.status === "PENDING_REVIEW";
  const isStale =
    pending &&
    DEMO_HOSPITALS.some((h) => state.beds[h.id] !== state.planBeds[h.id]);

  const noHospitalLabel =
    state.triage.required.ambulance > 0
      ? "No hospital has a free bed"
      : "Not needed: no ambulance requested";

  const chosenHospital = plan.hospital
    ? DEMO_HOSPITALS.find((h) => h.id === plan.hospital?.id) ?? null
    : null;

  const hospitalName = chosenHospital ? chosenHospital.name : noHospitalLabel;
  const hospitalMeta = chosenHospital
    ? `${haversineKm(DEMO_INCIDENT_SITE, {
        lat: chosenHospital.lat,
        lng: chosenHospital.lng,
      }).toFixed(1)} km (straight line) · ${
        state.planBeds[chosenHospital.id]
      } beds free · ICU ${chosenHospital.icuAvailable}`
    : "Units can still be dispatched. You decide.";

  const sortedHospitals = DEMO_HOSPITALS.map((h) => ({
    hospital: h,
    distanceKm: haversineKm(DEMO_INCIDENT_SITE, { lat: h.lat, lng: h.lng }),
  })).sort((a, b) => a.distanceKm - b.distanceKm);

  return (
    <div className="enter" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ border: "2px solid #2F49D1", borderRadius: 14, padding: "16px 18px" }}>
        <div style={{ fontSize: 12, color: "#46526B" }}>Destination in the current plan</div>
        <div style={{ fontSize: 20, fontWeight: 600, marginTop: 4 }}>{hospitalName}</div>
        <div style={{ fontSize: 13, color: "#46526B", marginTop: 2 }}>{hospitalMeta}</div>
      </div>

      {isStale && (
        <div
          role="status"
          className="enter"
          style={{
            background: "#F9E0B8",
            borderRadius: 10,
            padding: "12px 16px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            fontSize: 14,
          }}
        >
          <span>Bed counts changed. The plan has not moved yet.</span>
          <button
            type="button"
            onClick={() => dispatch({ type: "REFRESH_PLAN" })}
            style={{
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 8,
              border: 0,
              background: "#0F1A33",
              color: "#FFFFFF",
              fontSize: 14,
            }}
          >
            Refresh plan
          </button>
        </div>
      )}

      {sortedHospitals.map(({ hospital, distanceKm }) => {
        const beds = state.beds[hospital.id];
        const isChosen = chosenHospital?.id === hospital.id;
        return (
          <div
            key={hospital.id}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px 12px",
              alignItems: "center",
              padding: "10px 0",
              borderBottom: "1px solid #E6EAF3",
            }}
          >
            <div style={{ flex: "1 1 200px" }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{hospital.name}</div>
              <div style={{ fontSize: 12, color: "#46526B" }}>
                {distanceKm.toFixed(1)} km · {hospital.totalBeds} total · ICU {hospital.icuAvailable}
                {isChosen ? " · chosen" : ""}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                dispatch({ type: "SET_BEDS", hospitalId: hospital.id, beds: 0 })
              }
              aria-label={`Mark ${hospital.name} full`}
              style={{
                minHeight: 44,
                padding: "0 12px",
                borderRadius: 8,
                border: "1.5px solid #8590AD",
                background: "#FFFFFF",
                color: "#0F1A33",
                fontSize: 13,
              }}
            >
              Mark full
            </button>
            <button
              type="button"
              onClick={() =>
                dispatch({ type: "SET_BEDS", hospitalId: hospital.id, beds: beds - 5 })
              }
              aria-label={`Five fewer beds at ${hospital.name}`}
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
                minWidth: 64,
                textAlign: "center",
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {beds} beds
            </span>
            <button
              type="button"
              onClick={() =>
                dispatch({ type: "SET_BEDS", hospitalId: hospital.id, beds: beds + 5 })
              }
              aria-label={`Five more beds at ${hospital.name}`}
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
  );
}
