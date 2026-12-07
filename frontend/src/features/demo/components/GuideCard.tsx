import { GUIDE_STEPS, STATUS_BADGE_COLORS } from "../content";
import { formatLabel, type DemoStatus } from "../engine/reducer";
import { DEMO_INCIDENT_CODE } from "../engine/scenario";

export function GuideCard({
  step,
  reached,
  status,
  autoPlaying = false,
  autoDurationMs = 0,
  reducedMotion = false,
  onToggleAutoPlay,
}: {
  step: number;
  reached: number;
  status: DemoStatus;
  autoPlaying?: boolean;
  autoDurationMs?: number;
  reducedMotion?: boolean;
  onToggleAutoPlay?: () => void;
}) {
  const guide = GUIDE_STEPS[step];
  const badge = STATUS_BADGE_COLORS[status];
  const guideClass = step === 0 && reached === 0 ? "" : step % 2 ? "guide-b" : "guide-a";

  return (
    <section
      aria-live="polite"
      style={{
        position: "relative",
        overflow: "hidden",
        background: "linear-gradient(160deg, #EDF3FE 0%, #E2ECFB 100%)",
        border: "1px solid #CEDBF2",
        color: "#0F1A33",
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
          <div style={{ fontSize: 13, color: "#46526B", fontWeight: 500 }}>
            Step {step + 1} of 8
          </div>
          <h2
            style={{
              margin: "4px 0 0",
              fontSize: 30,
              fontWeight: 600,
              letterSpacing: "-0.01em",
              color: "#0F1A33",
            }}
          >
            {guide.title}
          </h2>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {!reducedMotion && onToggleAutoPlay && (
            <button
              type="button"
              onClick={onToggleAutoPlay}
              aria-pressed={autoPlaying}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                minHeight: 36,
                padding: "0 12px",
                borderRadius: 8,
                border: `1px solid ${autoPlaying ? "#C9D1E2" : "#2F49D1"}`,
                background: "#FFFFFF",
                color: "#0F1A33",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <span
                className={autoPlaying ? "tour-dot" : undefined}
                aria-hidden="true"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: autoPlaying ? "#16A34A" : "#B86E00",
                }}
              />
              {autoPlaying ? "Auto tour · Pause" : "Resume auto tour"}
            </button>
          )}
          <span
            className="landing-mono"
            style={{
              fontSize: 13,
              background: "#FFFFFF",
              border: "1px solid #C9D1E2",
              color: "#0F1A33",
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
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE2EE",
            borderRadius: 14,
            padding: 18,
          }}
        >
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: "#1E2F8F" }}>
            What you see
          </h3>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "#33405C" }}>
            {guide.see}
          </p>
        </div>
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE2EE",
            borderRadius: 14,
            padding: 18,
          }}
        >
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: "#1E2F8F" }}>
            What happens behind it
          </h3>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "#33405C" }}>
            {guide.system}
          </p>
        </div>
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #DCE2EE",
            borderRadius: 14,
            padding: 18,
          }}
        >
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: "#1E2F8F" }}>
            What you can do
          </h3>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "#33405C" }}>
            {guide.can}
          </p>
        </div>
      </div>

      {!reducedMotion && autoDurationMs > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 3,
            background: "#D6E0F5",
          }}
        >
          <span
            key={`${step}-${status}-${autoPlaying}`}
            className={autoPlaying ? "tour-progress-bar" : undefined}
            style={{
              display: "block",
              height: "100%",
              background: "#2F49D1",
              transformOrigin: "left center",
              transform: autoPlaying ? undefined : "scaleX(0)",
              animationDuration: autoPlaying ? `${autoDurationMs}ms` : undefined,
            }}
          />
        </div>
      )}
    </section>
  );
}
