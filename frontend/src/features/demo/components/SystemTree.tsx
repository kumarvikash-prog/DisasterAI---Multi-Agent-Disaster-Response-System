import { activeSystemNodes, SYSTEM_NODES } from "../content";

export function SystemTree({
  step,
  aiFailed,
  rejected,
}: {
  step: number;
  aiFailed: boolean;
  rejected: boolean;
}) {
  const activeSet = new Set(activeSystemNodes(step, aiFailed, rejected));

  return (
    <section
      style={{
        maxWidth: 1100,
        margin: "0 auto",
        padding: 24,
        display: "flex",
        flexDirection: "column",
        gap: 24,
        width: "100%",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          textAlign: "center",
          alignItems: "center",
        }}
      >
        <div
          style={{
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: "0.08em",
            color: "#2F49D1",
          }}
        >
          UNDER THE HOOD
        </div>
        <h2
          style={{
            margin: 0,
            fontSize: "clamp(28px, 3.4vw, 42px)",
            fontWeight: 600,
            letterSpacing: "-0.02em",
          }}
        >
          What is running at step {step + 1}
        </h2>
        <p style={{ margin: 0, maxWidth: 560, lineHeight: 1.6, color: "#46526B" }}>
          The filled boxes are working on the step you selected above.
        </p>
      </div>

      <div
        className="treewrap"
        style={{
          overflowX: "auto",
          borderRadius: 20,
          backgroundColor: "#EEF0FF",
          backgroundImage:
            "linear-gradient(#FFFFFF 1px, transparent 1px), linear-gradient(90deg, #FFFFFF 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        <div
          className="tree"
          style={{ position: "relative", width: 960, height: 830, margin: "0 auto" }}
        >
          <svg
            width="960"
            height="830"
            viewBox="0 0 960 830"
            fill="none"
            stroke="#98A4EE"
            strokeWidth="7"
            strokeLinecap="round"
            aria-hidden="true"
            style={{ position: "absolute", inset: 0 }}
          >
            <path d="M480 56V748" />
            <path d="M580 230H680" />
            <path d="M380 406H220Q180 406 180 446V474" />
            <path d="M580 406H740Q780 406 780 446V474" />
            <path d="M580 582H680" />
            <path d="M380 670H280" />
            <path d="M580 758H680" />
          </svg>

          {SYSTEM_NODES.map((node) => {
            const active = activeSet.has(node.id);
            return (
              <div
                key={node.id}
                data-node-id={node.id}
                data-active={active ? "true" : "false"}
                className="node tint"
                style={{
                  position: "absolute",
                  left: `${node.x}px`,
                  top: `${node.y}px`,
                  width: 200,
                  height: 56,
                  boxSizing: "border-box",
                  borderRadius: 12,
                  background: active ? "#2F49D1" : "#FFFFFF",
                  color: active ? "#FFFFFF" : "#0F1A33",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  textAlign: "center",
                  boxShadow: "0 16px 24px -14px rgba(47,73,209,0.5)",
                }}
              >
                <span style={{ fontSize: 14, fontWeight: 600 }}>{node.label}</span>
                <span style={{ fontSize: 11 }}>{node.sub}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
