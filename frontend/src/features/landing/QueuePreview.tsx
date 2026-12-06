import { Link } from "react-router-dom";
import { computePriority } from "../../shared/domain/priority";
import { PEER_SCENARIO_INCIDENTS, PRIMARY_SCENARIO } from "../../shared/domain/scenario";

function formatLevelTitle(level: string): string {
  return level.charAt(0).toUpperCase() + level.slice(1).toLowerCase();
}

export function QueuePreview() {
  const primaryPriority = computePriority(PRIMARY_SCENARIO.priorityInput);

  return (
    <figure style={{ margin: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
      <div
        style={{
          background: "#FFFFFF",
          color: "#0F1A33",
          borderRadius: 20,
          overflow: "hidden",
          boxShadow: "0 34px 60px -30px rgba(2, 8, 30, 0.7)",
        }}
      >
        <div
          style={{
            padding: "16px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <span style={{ fontSize: 16, fontWeight: 600 }}>Authority queue</span>
          <span
            style={{
              fontSize: 12,
              padding: "4px 10px",
              borderRadius: 999,
              background: "#DDEFFA",
            }}
          >
            Synthetic data
          </span>
        </div>

        <div
          style={{
            padding: "16px 20px 20px",
            borderTop: "1px solid #E6EAF3",
            borderLeft: "4px solid #2F49D1",
            background: "#F4F6FF",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span className="landing-mono" style={{ fontSize: 13, color: "#46526B" }}>
              {PRIMARY_SCENARIO.code}
            </span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 500,
                padding: "4px 10px",
                borderRadius: 999,
                background: "#F9E0B8",
              }}
            >
              {PRIMARY_SCENARIO.statusLabel}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 18, fontWeight: 500 }}>{PRIMARY_SCENARIO.headline}</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 22, fontWeight: 600 }}>{primaryPriority.score}</span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: "3px 9px",
                  borderRadius: 999,
                  background: "#B42318",
                  color: "#FFFFFF",
                }}
              >
                {primaryPriority.level}
              </span>
            </span>
          </div>

          <div style={{ fontSize: 14, lineHeight: 1.55, color: "#33405C" }}>
            {PRIMARY_SCENARIO.suggestionText}
          </div>

          <Link
            className="cta"
            to="/demo/authority"
            style={{
              alignSelf: "flex-start",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              minHeight: 44,
              padding: "0 18px",
              borderRadius: 10,
              background: "#0F1A33",
              color: "#FFFFFF",
              fontWeight: 500,
              fontSize: 15,
              textDecoration: "none",
            }}
          >
            Review and approve
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M4 12L12 4M5 4h7v7" />
            </svg>
          </Link>
        </div>

        {PEER_SCENARIO_INCIDENTS.map((item) => (
          <div
            key={item.code}
            style={{
              padding: "14px 20px",
              borderTop: "1px solid #E6EAF3",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                fontSize: 13,
                color: "#46526B",
              }}
            >
              <span className="landing-mono">{item.code}</span>
              <span>{item.statusLabel}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 15 }}>
              <span>{item.hazardLabel}</span>
              <span style={{ color: "#33405C" }}>
                {item.score} · {formatLevelTitle(item.level)}
              </span>
            </div>
          </div>
        ))}
      </div>

      <figcaption style={{ fontSize: 13, lineHeight: 1.5, color: "#C5CDE3" }}>
        A still from the demo's queue. In the demo, you make the call.
      </figcaption>
    </figure>
  );
}
