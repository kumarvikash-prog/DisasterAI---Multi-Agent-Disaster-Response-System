import type { ReactNode } from "react";

export interface MetricCounterItem {
  label: string;
  value: string | number;
  subtext?: string;
  subtextColor?: string;
  valueColor?: string;
  icon?: ReactNode;
}

export function MetricCounters({
  items,
  ariaLabel = "Summary counters",
}: {
  items: ReadonlyArray<MetricCounterItem>;
  ariaLabel?: string;
}) {
  return (
    <section
      aria-label={ariaLabel}
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {items.map((item) => (
        <div
          key={item.label}
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE2EE",
            borderRadius: 16,
            padding: "18px 20px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#46526B",
              }}
            >
              {item.label}
            </span>
            {item.icon}
          </div>
          <div
            style={{
              fontSize: 30,
              fontWeight: 600,
              lineHeight: 1.1,
              fontVariantNumeric: "tabular-nums",
              color: item.valueColor ?? "#0F1A33",
            }}
          >
            {item.value}
          </div>
          {item.subtext && (
            <div
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: item.subtextColor ?? "#46526B",
              }}
            >
              {item.subtext}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
