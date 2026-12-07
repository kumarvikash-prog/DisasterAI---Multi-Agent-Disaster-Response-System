export interface PriorityFactorItem {
  label: string;
  max: number;
  points: number;
  color: string;
}

export function PriorityFactorBars({
  score,
  level,
  note,
  factors,
  animateBars = false,
}: {
  score: number | null;
  level: string | null;
  note?: string;
  factors: ReadonlyArray<PriorityFactorItem>;
  animateBars?: boolean;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 14, flexWrap: "wrap" }}>
        <span
          style={{
            fontSize: 56,
            lineHeight: 1,
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
            color: "#0F1A33",
          }}
        >
          {score ?? "—"}
        </span>
        {level && (
          <span
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: level.toUpperCase() === "CRITICAL" ? "#B42318" : "#1E2F8F",
            }}
          >
            {level}
          </span>
        )}
        {note && <span style={{ fontSize: 13, color: "#46526B" }}>{note}</span>}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {factors.map((f) => (
          <div key={f.label} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
              <span style={{ color: "#0F1A33" }}>{f.label}</span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600, color: "#0F1A33" }}>
                {f.points.toFixed(1)} of {f.max}
              </span>
            </div>
            <div
              aria-hidden="true"
              style={{ height: 10, borderRadius: 6, background: "#E6EAF3", overflow: "hidden" }}
            >
              <div
                className={animateBars ? "bar" : undefined}
                style={{
                  height: "100%",
                  width: `${Math.min(100, Math.max(0, Math.round((f.points / f.max) * 100)))}%`,
                  background: f.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
