import type { DemoQueueIncident } from "../engine/reducer";

export function Counters({ incidents }: { incidents: DemoQueueIncident[] }) {
  const activeCount = incidents.filter(
    (q) => q.status === "PENDING_REVIEW" || q.status === "DISPATCHED",
  ).length;
  const criticalCount = incidents.filter((q) => q.level === "CRITICAL" && q.scored).length;
  const dispatchedCount = incidents.filter((q) => q.status === "DISPATCHED").length;
  const resolvedCount = incidents.filter((q) => q.status === "RESOLVED").length;

  const counters = [
    { label: "Active", value: activeCount },
    { label: "Critical", value: criticalCount },
    { label: "Dispatched", value: dispatchedCount },
    { label: "Resolved", value: resolvedCount },
  ];

  return (
    <section
      aria-label="Incident counters"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        gap: 12,
      }}
    >
      {counters.map((c) => (
        <div
          key={c.label}
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE2EE",
            borderRadius: 14,
            padding: "14px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: 8,
          }}
        >
          <span style={{ fontSize: 14, color: "#46526B" }}>{c.label}</span>
          <span style={{ fontSize: 30, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
            {c.value}
          </span>
        </div>
      ))}
    </section>
  );
}
