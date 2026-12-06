import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { DEMO_ENABLED } from "../../shared/config/features";
import { WORKFLOW_STEPS } from "./content";

const STEP_DURATION_MS = 3500;

function StepIcon({ step }: { step: number }): ReactNode {
  switch (step) {
    case 0:
      return (
        <>
          <rect x="74" y="56" width="72" height="112" rx="12" fill="#FFFFFF" />
          <path d="M88 84h44M88 100h44M88 116h26" />
          <path d="M152 118l20 34h-40z" fill="#FFFFFF" />
          <path d="M152 130v8M152 145v1" />
        </>
      );
    case 1:
      return (
        <>
          <rect x="56" y="64" width="76" height="92" rx="10" fill="#FFFFFF" />
          <path d="M70 88h48M70 104h36M70 120h44" />
          <circle cx="138" cy="120" r="28" fill="#FFFFFF" />
          <path d="M158 140l20 20M128 120h20M138 110v20" />
        </>
      );
    case 2:
      return (
        <>
          <path d="M56 150a62 62 0 1 1 108 0" fill="#FFFFFF" />
          <path d="M110 120l30-34M62 150h96M70 112l10 5M110 70v12M150 112l-10 5" />
          <circle cx="110" cy="120" r="7" fill="#1E2F8F" />
        </>
      );
    case 3:
      return (
        <>
          <rect x="46" y="86" width="82" height="50" rx="8" fill="#FFFFFF" />
          <path d="M128 100h26l20 20v16h-46z" fill="#FFFFFF" />
          <circle cx="72" cy="140" r="12" fill="#FFFFFF" />
          <circle cx="150" cy="140" r="12" fill="#FFFFFF" />
          <path d="M87 98v24M75 110h24" />
        </>
      );
    case 4:
      return (
        <>
          <path d="M62 164V72h96v92M46 164h128" fill="#FFFFFF" />
          <path d="M110 86v28M96 100h28M96 164v-28h28v28M78 128h4M138 128h4" />
        </>
      );
    case 5:
      return (
        <>
          <circle cx="96" cy="86" r="24" fill="#FFFFFF" />
          <path d="M56 162c0-26 18-42 40-42s40 16 40 42z" fill="#FFFFFF" />
          <circle cx="152" cy="94" r="26" fill="#FFFFFF" />
          <path d="M140 95l9 9 17-19" />
        </>
      );
    case 6:
      return (
        <>
          <circle cx="60" cy="156" r="10" fill="#FFFFFF" />
          <path d="M68 148c30-8 10-40 40-50s36-6 44-26" strokeDasharray="8 8" />
          <path d="M134 66l28-12-6 30z" fill="#FFFFFF" />
          <path d="M130 132h40M130 150h28" />
        </>
      );
    default:
      return (
        <>
          <circle cx="110" cy="110" r="48" fill="#FFFFFF" />
          <path d="M88 112l16 16 30-34" />
          <path d="M48 94a64 64 0 0 1 28-36M76 58l-18 0M76 58l-4 17M172 126a64 64 0 0 1-28 36M144 162h18M144 162l4-17" />
        </>
      );
  }
}

export function WorkflowStepper({ demoEnabled = DEMO_ENABLED }: { demoEnabled?: boolean }) {
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [isInView, setIsInView] = useState(true);
  const [isPageHidden, setIsPageHidden] = useState(
    typeof document !== "undefined" ? document.visibilityState === "hidden" : false,
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsPageHidden(document.visibilityState === "hidden");
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInView(entry.isIntersecting);
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isPlaying = autoPlay && isInView && !isPageHidden && !prefersReducedMotion;

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    const timer = window.setInterval(() => {
      setStep((prev) => (prev + 1) % WORKFLOW_STEPS.length);
      setMoved(true);
    }, STEP_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const current = WORKFLOW_STEPS[step];
  const isLast = step === WORKFLOW_STEPS.length - 1;
  const swapClass = moved ? (step % 2 ? "swap-b" : "swap-a") : undefined;

  const selectStep = (index: number) => {
    setAutoPlay(false);
    setStep(index);
    setMoved(true);
  };

  const handleNext = () => {
    setAutoPlay(false);
    setStep((prev) => Math.min(WORKFLOW_STEPS.length - 1, prev + 1));
    setMoved(true);
  };

  const toggleAutoPlay = () => {
    setAutoPlay((prev) => !prev);
  };

  return (
    <section
      ref={sectionRef}
      id="workflow"
      style={{
        maxWidth: 1200,
        margin: "0 auto",
        padding: "112px 24px",
        display: "flex",
        flexDirection: "column",
        gap: 40,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 20,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 680 }}>
          <h2
            style={{
              margin: 0,
              fontSize: "clamp(30px, 3.6vw, 46px)",
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              fontWeight: 500,
            }}
          >
            Eight steps from report to resolution. The decisions that move units stay human.
          </h2>
          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: "#46526B" }}>
            Follow the same synthetic incident through the system, or select any step to inspect it.
          </p>
        </div>

        {!prefersReducedMotion && (
          <button
            type="button"
            className="btn-soft"
            onClick={toggleAutoPlay}
            aria-label={autoPlay ? "Pause workflow" : "Play workflow"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 10,
              border: "1.5px solid #DCE2EE",
              background: "#FFFFFF",
              color: "#0F1A33",
              fontSize: 14,
              fontWeight: 500,
            }}
          >
            {autoPlay ? (
              <>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M4.5 2.5v9M9.5 2.5v9" />
                </svg>
                <span>Pause</span>
              </>
            ) : (
              <>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M4 2.5l7.5 4.5L4 11.5V2.5z" />
                </svg>
                <span>Play</span>
              </>
            )}
          </button>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          gap: 8,
        }}
      >
        {WORKFLOW_STEPS.map((item, idx) => {
          const isCurrent = idx === step;
          const isReached = idx <= step;
          const useAutoProgress = isCurrent && isPlaying;
          return (
            <button
              key={item.short}
              type="button"
              className="step-btn"
              onClick={() => selectStep(idx)}
              aria-pressed={isCurrent}
              style={{
                textAlign: "left",
                background: "transparent",
                border: 0,
                padding: "0 0 8px",
                minHeight: 64,
                color: "#0F1A33",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <span
                className="step-track"
                aria-hidden="true"
                style={{
                  display: "block",
                  height: 4,
                  borderRadius: 4,
                  background: "#C9D1E2",
                  overflow: "hidden",
                }}
              >
                <span
                  key={useAutoProgress ? `auto-${step}` : `bar-${idx}`}
                  className={useAutoProgress ? "stepfill stepfill-auto" : "stepfill"}
                  style={{
                    display: "block",
                    height: "100%",
                    transformOrigin: "left center",
                    background: isCurrent ? "#2F49D1" : "#0F1A33",
                    transform: useAutoProgress
                      ? undefined
                      : isReached
                        ? "scaleX(1)"
                        : "scaleX(0)",
                  }}
                />
              </span>
              <span
                className="step-label"
                style={{
                  fontSize: 15,
                  fontWeight: isCurrent ? 600 : 400,
                  color: isCurrent ? "#2F49D1" : "#0F1A33",
                  transition: "color 150ms ease",
                }}
              >
                {item.short}
              </span>
              <span style={{ fontSize: 12, color: "#4A5670" }}>{item.actor}</span>
            </button>
          );
        })}
      </div>

      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 20,
          border: "1px solid #E6EAF3",
          boxShadow: "0 20px 44px -32px rgba(30,47,143,0.28)",
          padding: "clamp(24px, 4vw, 48px)",
          display: "flex",
          flexWrap: "wrap",
          gap: 48,
          alignItems: "center",
        }}
      >
        <div style={{ flex: "0 1 240px", margin: "0 auto" }}>
          <svg
            viewBox="0 0 220 220"
            width="100%"
            fill="none"
            stroke="#1E2F8F"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle
              className="ring"
              cx="110"
              cy="110"
              r="102"
              strokeWidth="2"
              strokeDasharray="10 9"
              style={{
                transformOrigin: "110px 110px",
                transform: `rotate(${step * 45}deg)`,
              }}
            />
            <circle
              key={moved ? `disc-${step}` : "disc-init"}
              className={moved ? "ring-disc-pulse" : undefined}
              cx="110"
              cy="110"
              r="80"
              fill="#CFE6FA"
              stroke="none"
            />
            <g key={step} className={moved ? "icon-in" : undefined}>
              <StepIcon step={step} />
            </g>
          </svg>
        </div>

        <div
          key={`desc-${step}`}
          className={swapClass}
          style={{
            flex: "1 1 280px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 16,
            alignItems: "flex-start",
          }}
        >
          <div
            className="who"
            style={{
              fontSize: 13,
              fontWeight: 500,
              background: "#DDEFFA",
              borderRadius: 999,
              padding: "6px 14px",
            }}
          >
            {current.who}
          </div>
          <h3
            style={{
              margin: 0,
              fontSize: 30,
              fontWeight: 600,
              letterSpacing: "-0.01em",
            }}
          >
            {current.title}
          </h3>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: "#46526B" }}>
            {current.desc}
          </p>
          {!isLast && (
            <button
              type="button"
              className="btn-soft"
              onClick={handleNext}
              style={{
                minHeight: 46,
                padding: "0 20px",
                borderRadius: 10,
                border: "1.5px solid #0F1A33",
                background: "#FFFFFF",
                color: "#0F1A33",
                fontSize: 15,
                fontWeight: 500,
              }}
            >
              Next step
            </button>
          )}
          {isLast && demoEnabled && (
            <Link
              to="/demo/authority"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 46,
                padding: "0 20px",
                borderRadius: 10,
                background: "#2F49D1",
                color: "#FFFFFF",
                fontSize: 15,
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              Try it yourself in the demo
            </Link>
          )}
        </div>

        <dl
          key={`rows-${step}`}
          className={swapClass}
          aria-live={isPlaying ? "off" : "polite"}
          style={{
            flex: "1 1 300px",
            minWidth: 0,
            margin: 0,
            background: "#F6F8FC",
            borderRadius: 14,
            padding: "8px 20px",
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: 13,
            lineHeight: 1.55,
          }}
        >
          {current.rows.map((row) => (
            <div
              key={row.k}
              className="row"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 2,
                padding: "12px 0",
                borderBottom: "1px solid #DCE2EE",
              }}
            >
              <dt style={{ color: "#4A5670" }}>{row.k}</dt>
              <dd style={{ margin: 0, fontWeight: 500, overflowWrap: "anywhere" }}>{row.v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
