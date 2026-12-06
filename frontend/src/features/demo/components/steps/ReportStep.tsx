import { DEMO_INCIDENT_SITE, DEMO_LANDMARK, DEMO_REPORT_TEXT } from "../../engine/scenario";

export function ReportStep({ animate = false }: { animate?: boolean }) {
  return (
    <div
      className={animate ? "enter" : undefined}
      style={{ display: "flex", flexDirection: "column", gap: 18 }}
    >
      <div
        style={{
          borderRadius: 14,
          background: "#DDEFFA",
          padding: 22,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 600, color: "#1E2F8F" }}>NEW CITIZEN REPORT</div>
        <p style={{ margin: 0, fontSize: 22, lineHeight: 1.45 }}>“{DEMO_REPORT_TEXT}”</p>
      </div>

      <dl
        style={{
          margin: 0,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: 12,
        }}
      >
        <div style={{ background: "#F6F8FC", borderRadius: 10, padding: 14 }}>
          <dt style={{ fontSize: 12, color: "#46526B" }}>People affected</dt>
          <dd style={{ margin: "4px 0 0", fontSize: 18, fontWeight: 600 }}>15</dd>
        </div>
        <div style={{ background: "#F6F8FC", borderRadius: 10, padding: 14 }}>
          <dt style={{ fontSize: 12, color: "#46526B" }}>Location</dt>
          <dd style={{ margin: "4px 0 0", fontSize: 15, fontWeight: 600 }}>
            {DEMO_INCIDENT_SITE.lat.toFixed(4)}, {DEMO_INCIDENT_SITE.lng.toFixed(4)}
          </dd>
        </div>
        <div style={{ background: "#F6F8FC", borderRadius: 10, padding: 14 }}>
          <dt style={{ fontSize: 12, color: "#46526B" }}>Landmark</dt>
          <dd style={{ margin: "4px 0 0", fontSize: 15, fontWeight: 600 }}>{DEMO_LANDMARK}</dd>
        </div>
      </dl>
    </div>
  );
}
