import { GUIDE_STEPS, STATUS_BADGE_COLORS } from "../content";
import { formatLabel, type DemoStatus } from "../engine/reducer";
import { DEMO_INCIDENT_CODE } from "../engine/scenario";

export function GuideCard({
  step,
  reached,
  status,
}: {
  step: number;
  reached: number;
  status: DemoStatus;
}) {
  const guide = GUIDE_STEPS[step];
  const badge = STATUS_BADGE_COLORS[status];
  const guideClass = step === 0 && reached === 0 ? "" : step % 2 ? "guide-b" : "guide-a";

  return (
    <section
      aria-live="polite"
      style={{
        background: "#0F1A33",
        color: "#FFFFFF",
        borderRadius: 20,
        padding: 28,
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "center",
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: "#C5CDE3" }}>Step {step + 1} of 8</div>
          <h2
            style={{
              margin: "4px 0 0",
              fontSize: 30,
              fontWeight: 600,
              letterSpacing: "-0.01em",
            }}
          >
            {guide.title}
          </h2>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <span
            className="landing-mono"
            style={{
              fontSize: 13,
              border: "1px solid #55628A",
              borderRadius: 8,
              padding: "7px 12px",
            }}
          >
            {DEMO_INCIDENT_CODE}
          </span>
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              background: badge.bg,
              color: badge.fg,
              borderRadius: 8,
              padding: "8px 12px",
            }}
          >
            {formatLabel(status)}
          </span>
        </div>
      </div>

      <div
        key={step}
        className={guideClass}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 12,
        }}
      >
        <div style={{ background: "#1B2848", borderRadius: 14, padding: 18 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: "#AFC0FF" }}>
            What you see
          </h3>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{guide.see}</p>
        </div>
        <div style={{ background: "#1B2848", borderRadius: 14, padding: 18 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: "#AFC0FF" }}>
            What happens behind it
          </h3>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{guide.system}</p>
        </div>
        <div style={{ background: "#1B2848", borderRadius: 14, padding: 18 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: "#AFC0FF" }}>
            What you can do
          </h3>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{guide.can}</p>
        </div>
      </div>
    </section>
  );
}
