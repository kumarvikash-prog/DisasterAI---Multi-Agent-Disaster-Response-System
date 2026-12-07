import { RAIL_STEPS } from "../content";
import type { DemoStatus } from "../engine/reducer";

export function StepRail({
  step,
  reached,
  status,
  onSelect,
}: {
  step: number;
  reached: number;
  status: DemoStatus;
  onSelect: (index: number) => void;
}) {
  const rejected = status === "REJECTED";
  const analyzing = status === "ANALYZING";

  return (
    <nav
      className="rail"
      aria-label="Demo steps"
      style={{
        flex: "1 1 230px",
        maxWidth: "100%",
        background: "#EEF1F9",
        borderRadius: 20,
        padding: "24px 18px",
      }}
    >
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
        {RAIL_STEPS.map((item, i) => {
          const isCurrent = i === step;
          const isDone = i < reached;
          const isDisabled = i > reached || (rejected && i > 5) || (analyzing && i !== 1);
          const dotBg = isCurrent ? "#2F49D1" : isDone ? "#DDE3FF" : "#EEF1F9";
          const iconColor = isCurrent ? "#FFFFFF" : isDisabled ? "#8590AD" : "#2F49D1";
          const titleColor = isDisabled ? "#5C6784" : "#1E2F8F";
          const shadow = isCurrent
            ? "0 0 0 4px #C5CEFF, 0 14px 22px -8px rgba(47,73,209,0.55)"
            : "0 10px 18px -10px rgba(47,73,209,0.45)";
          const tubeColor = isDone ? "#C5CEFF" : "#FFFFFF";

          return (
            <li key={item.title} style={{ display: "flex", flexDirection: "column" }}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                disabled={isDisabled}
                aria-current={isCurrent ? "step" : undefined}
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "center",
                  textAlign: "left",
                  border: 0,
                  background: "transparent",
                  padding: 0,
                  color: "#0F1A33",
                  minHeight: 58,
                }}
              >
                <span
                  className={isCurrent ? "disc demo-step-current" : "disc"}
                  style={{
                    flex: "0 0 58px",
                    height: 58,
                    borderRadius: 999,
                    background: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: shadow,
                  }}
                >
                  <span
                    className="tint"
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 999,
                      background: dotBg,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke={iconColor}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={item.icon} />
                    </svg>
                  </span>
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 15, fontWeight: 600, color: titleColor }}>
                    {item.title}
                  </span>
                  <span className="sub" style={{ fontSize: 12, color: "#46526B" }}>
                    {item.sub}
                  </span>
                </span>
              </button>
              {i < RAIL_STEPS.length - 1 && (
                <span
                  className="tint"
                  aria-hidden="true"
                  style={{
                    display: "block",
                    width: 10,
                    height: 20,
                    margin: "-2px 0 -2px 24px",
                    background: tubeColor,
                    boxShadow: "0 6px 12px -6px rgba(47,73,209,0.35)",
                  }}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
