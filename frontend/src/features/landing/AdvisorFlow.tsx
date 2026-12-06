import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { advisorReducer, advisorView, initialAdvisorState } from "./advisor/advisorFlow";

const SUGGESTIONS: ReadonlyArray<{ label: string; value: string }> = [
  { label: "hazards", value: "BUILDING_COLLAPSE" },
  { label: "urgency", value: "CRITICAL" },
  { label: "risk flags", value: "TRAPPED_PEOPLE, INJURIES" },
  { label: "units", value: "2 ambulances, 1 rescue team" },
];

const SAFETY_CHECKS: ReadonlyArray<string> = [
  "Fits the strict schema",
  "Counts clamped to 0 to 10",
  "Report text treated as data",
];

function NodeHeader({
  title,
  subtitle,
  iconPath,
}: {
  title: string;
  subtitle: string;
  iconPath: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span
        aria-hidden="true"
        style={{
          flex: "none",
          width: 36,
          height: 36,
          borderRadius: 999,
          background: "#EEF1F9",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#1E2F8F"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={iconPath} />
        </svg>
      </span>
      <div>
        <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.25 }}>{title}</div>
        <div style={{ fontSize: 13, color: "#46526B" }}>{subtitle}</div>
      </div>
    </div>
  );
}

export function AdvisorFlow() {
  const [prefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [inView, setInView] = useState(false);
  const [state, dispatch] = useReducer(advisorReducer, undefined, initialAdvisorState);
  const sectionRef = useRef<HTMLElement | null>(null);
  const sequenceStartedRef = useRef(false);
  const userInteractedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const view = advisorView(state);

  const clearAutoTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || inView) {
      return;
    }
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.22 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, prefersReducedMotion]);

  useEffect(() => {
    if (
      !inView ||
      prefersReducedMotion ||
      sequenceStartedRef.current ||
      userInteractedRef.current
    ) {
      return;
    }
    sequenceStartedRef.current = true;

    const schedule = (delayMs: number, action: Parameters<typeof dispatch>[0]) => {
      const id = window.setTimeout(() => {
        if (!userInteractedRef.current) {
          dispatch(action);
        }
      }, delayMs);
      timersRef.current.push(id);
    };

    schedule(400, { type: "NEXT" });
    schedule(1850, { type: "NEXT" });
    schedule(3400, { type: "TRY" });
    schedule(5600, { type: "NEXT" });

    return clearAutoTimers;
  }, [clearAutoTimers, inView, prefersReducedMotion]);

  const handleNext = () => {
    userInteractedRef.current = true;
    clearAutoTimers();
    dispatch({ type: "NEXT" });
  };

  const handleTry = () => {
    userInteractedRef.current = true;
    clearAutoTimers();
    dispatch({ type: "TRY" });
  };

  const stageClass = ["stage", inView && !prefersReducedMotion ? "adv-entered" : "", view.tryClass]
    .filter(Boolean)
    .join(" ");

  return (
    <section
      ref={sectionRef}
      data-play={inView ? "1" : "0"}
      style={{
        background: "#FFFFFF",
        borderTop: "1px solid #DCE2EE",
        borderBottom: "1px solid #DCE2EE",
      }}
    >
      <div
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "112px 24px",
          display: "flex",
          flexDirection: "column",
          gap: 48,
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "24px 64px",
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          <h2
            style={{
              flex: "1 1 380px",
              margin: 0,
              fontSize: "clamp(30px, 3.6vw, 46px)",
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              fontWeight: 500,
            }}
          >
            The AI advises.
            <br />
            It never dispatches.
          </h2>
          <div
            style={{
              flex: "1 1 420px",
              maxWidth: 540,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.65, color: "#46526B" }}>
              One language model call reads the report. It can suggest hazards, urgency, risk flags,
              unit counts and a summary, and nothing else. It cannot write to the database, choose a
              specific unit or approve anything.
            </p>
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.65, color: "#46526B" }}>
              Its output is validated against a strict schema, counts are clamped, and report text
              is treated as data rather than instructions.
            </p>
          </div>
        </div>

        <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            className={stageClass}
            style={{
              background: "#F6F8FC",
              border: "1px solid #DCE2EE",
              borderRadius: 20,
              padding: 28,
            }}
          >
            <div className="adv-grid">
              <div className="advn" style={{ borderColor: view.b1 }}>
                <NodeHeader
                  title="Citizen report"
                  subtitle="The input"
                  iconPath="M5 4h14v12H9l-4 4zM8 8h8M8 12h5"
                />
                <span className="advc" aria-hidden="true">
                  <span
                    className="cf"
                    style={{ background: "#2F49D1", transform: `scaleX(${view.c1})` }}
                  />
                </span>
                <div
                  className="landing-mono"
                  style={{ fontSize: 14, lineHeight: 1.65 }}
                >
                  <span className="hl" style={{ background: view.hlBg }}>
                    Building collapsed
                  </span>{" "}
                  near the railway station, around{" "}
                  <span className="hl" style={{ background: view.hlBg }}>
                    15 people trapped
                  </span>
                  ,{" "}
                  <span className="hl" style={{ background: view.hlBg }}>
                    ambulance
                  </span>{" "}
                  needed urgently.
                </div>
              </div>

              <div className="advn" style={{ borderColor: view.b2 }}>
                <NodeHeader
                  title="AI advisor"
                  subtitle="Suggests only"
                  iconPath="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"
                />
                <span className="advc" aria-hidden="true">
                  <span
                    className="cf"
                    style={{ background: "#2F49D1", transform: `scaleX(${view.c2})` }}
                  />
                </span>
                <div
                  style={{
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: "#46526B",
                    border: "1.5px dashed #C9D1E2",
                    borderRadius: 10,
                    padding: "10px 12px",
                    display: view.showSuggestion ? "none" : "block",
                  }}
                >
                  No suggestion yet. It waits for a report.
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {SUGGESTIONS.map((item) => (
                    <div
                      key={item.label}
                      className="air"
                      style={{
                        opacity: view.showSuggestion ? 1 : 0,
                        transform: `translateY(${view.showSuggestion ? "0" : "6px"})`,
                      }}
                    >
                      <div className="landing-mono" style={{ fontSize: 12, color: "#46526B" }}>
                        {item.label}
                      </div>
                      <div style={{ fontSize: 14, lineHeight: 1.4 }}>{item.value}</div>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    marginTop: "auto",
                    alignSelf: "flex-start",
                    fontSize: 12,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "#DDEFFA",
                  }}
                >
                  Read access only
                </div>
              </div>

              <div className="advn" style={{ borderColor: view.b3 }}>
                <NodeHeader
                  title="Safety checks"
                  subtitle="Automatic"
                  iconPath="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4"
                />
                <span className="advc" aria-hidden="true">
                  <span
                    className="cf"
                    style={{ background: "#E8A33D", transform: `scaleX(${view.c3})` }}
                  />
                </span>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {SAFETY_CHECKS.map((label) => (
                    <div
                      key={label}
                      className="tkr"
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        fontSize: 14,
                        lineHeight: 1.4,
                      }}
                    >
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 20 20"
                        aria-hidden="true"
                        style={{ flex: "none", marginTop: 1 }}
                      >
                        <circle
                          className="tkc"
                          cx="10"
                          cy="10"
                          r="8.5"
                          strokeWidth="1.5"
                          style={{ fill: view.tkFill, stroke: view.tkLine }}
                        />
                        <path
                          className="tk"
                          pathLength={1}
                          d="M6 10.4l2.6 2.6L14 7.4"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{
                            strokeDasharray: "1 1",
                            strokeDashoffset: view.tkOff,
                          }}
                        />
                      </svg>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    marginTop: "auto",
                    alignSelf: "flex-start",
                    fontSize: 12,
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: "#DDEFFA",
                  }}
                >
                  Rejects anything else
                </div>
              </div>

              <div className="advn" style={{ borderColor: view.b4 }}>
                <NodeHeader
                  title="Authority"
                  subtitle="A person decides"
                  iconPath="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"
                />
                <span className="advc" aria-hidden="true">
                  <span
                    className="cf"
                    style={{ background: "#0F1A33", transform: `scaleX(${view.c4})` }}
                  />
                </span>
                <div
                  aria-live="polite"
                  className="chipT"
                  style={{
                    alignSelf: "flex-start",
                    fontSize: 13,
                    fontWeight: 500,
                    padding: "7px 14px",
                    borderRadius: 999,
                    background: view.chipBg,
                  }}
                >
                  {view.chip}
                </div>
                <div style={{ fontSize: 14, lineHeight: 1.55, color: "#33405C" }}>
                  {view.chipNote}
                </div>
              </div>

              <div className="advn adv5" style={{ borderColor: view.b5 }}>
                <NodeHeader
                  title="Units and database"
                  subtitle="Written after approval only"
                  iconPath="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19v-1M17 19v-1"
                />
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 14,
                    lineHeight: 1.5,
                  }}
                >
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#33405C"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{ flex: "none", display: view.unlocked ? "none" : "block" }}
                  >
                    <path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z" />
                  </svg>
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#2F49D1"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{ flex: "none", display: view.unlocked ? "block" : "none" }}
                  >
                    <path d="M7 11V8a5 5 0 0 1 9.5-2M5 11h14v9H5z" />
                  </svg>
                  <span>{view.unitsText}</span>
                </div>
              </div>
            </div>

            <div className="adv-lane" aria-hidden="true">
              <span
                className="ln"
                style={{ left: "29.4%", top: 0, height: 40, borderLeftWidth: 2 }}
              />
              <span
                className="ln"
                style={{ left: "29.4%", top: 40, width: "61.8%", borderTopWidth: 2 }}
              />
              <span
                className="ln"
                style={{ left: "91.2%", top: 0, height: 40, borderLeftWidth: 2 }}
              />
              <span style={{ position: "absolute", left: "31%", top: 50, fontSize: 13, color: "#46526B" }}>
                A direct route to the units. The AI does not have one.
              </span>
              <span className="wall" />
              <span
                style={{
                  position: "absolute",
                  left: "80.9%",
                  top: 66,
                  transform: "translateX(-50%)",
                  whiteSpace: "nowrap",
                  fontSize: 13,
                  fontWeight: 600,
                  color: view.wallColor,
                }}
              >
                {view.wallText}
              </span>
              <div className="pkX">
                <span className="pk" />
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "16px 24px",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <p
              aria-live="polite"
              style={{
                margin: 0,
                flex: "1 1 420px",
                minWidth: 0,
                fontSize: 16,
                lineHeight: 1.6,
                paddingLeft: 14,
                borderLeft: `3px solid ${view.msgBorderColor}`,
              }}
            >
              {view.msg}
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button
                type="button"
                className={view.callOn ? "call-on" : undefined}
                onClick={handleNext}
                style={{
                  minHeight: 48,
                  padding: "0 22px",
                  borderRadius: 10,
                  border: "1.5px solid #0F1A33",
                  background: view.goBg,
                  color: view.goFg,
                  fontSize: 15,
                  fontWeight: 600,
                }}
              >
                {view.goLabel}
              </button>
              <button
                type="button"
                onClick={handleTry}
                style={{
                  minHeight: 48,
                  padding: "0 22px",
                  borderRadius: 10,
                  border: "1.5px solid #8590AD",
                  background: "#FFFFFF",
                  color: "#0F1A33",
                  fontSize: 15,
                  fontWeight: 500,
                }}
              >
                Make the AI try to dispatch
              </button>
            </div>
          </div>

          <figcaption style={{ textAlign: "right", fontSize: 13, color: "#4A5670" }}>
            Fig. A: the AI can reach the authority's queue. It cannot reach the units.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
