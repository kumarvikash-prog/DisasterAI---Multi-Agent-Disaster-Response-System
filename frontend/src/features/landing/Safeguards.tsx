import { useEffect, useId, useRef, useState } from "react";

type PosterKey = "A" | "B" | "C";

const STEP_B_DELAY_MS = 1450;
const STEP_C_DELAY_MS = 3200;

function playClass(count: number): string {
  if (count === 0) return "";
  return `played ${count % 2 === 1 ? "play-a" : "play-b"}`;
}

export function Safeguards() {
  const [prefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [plays, setPlays] = useState<Record<PosterKey, number>>(() =>
    prefersReducedMotion ? { A: 1, B: 1, C: 1 } : { A: 0, B: 0, C: 0 },
  );
  const [inView, setInView] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  const sectionRef = useRef<HTMLElement | null>(null);
  const sequenceStartedRef = useRef(prefersReducedMotion);

  const baseId = useId();
  const filterA = `${baseId}-g1`;
  const filterB = `${baseId}-g2`;
  const filterC = `${baseId}-g3`;

  useEffect(() => {
    if (prefersReducedMotion || inView) {
      return;
    }
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, prefersReducedMotion]);

  useEffect(() => {
    if (!inView || prefersReducedMotion || sequenceStartedRef.current) {
      return;
    }
    sequenceStartedRef.current = true;

    setPlays((prev) => (prev.A === 0 ? { ...prev, A: 1 } : prev));

    const timerB = window.setTimeout(() => {
      setPlays((prev) => (prev.B === 0 ? { ...prev, B: 1 } : prev));
    }, STEP_B_DELAY_MS);

    const timerC = window.setTimeout(() => {
      setPlays((prev) => (prev.C === 0 ? { ...prev, C: 1 } : prev));
    }, STEP_C_DELAY_MS);

    return () => {
      window.clearTimeout(timerB);
      window.clearTimeout(timerC);
    };
  }, [inView, prefersReducedMotion]);

  const replayPoster = (key: PosterKey) => {
    if (prefersReducedMotion) return;
    setPlays((prev) => ({ ...prev, [key]: prev[key] + 1 }));
  };

  return (
    <section
      ref={sectionRef}
      id="safeguards"
      style={{
        maxWidth: 1200,
        margin: "0 auto",
        padding: "112px 24px",
        display: "flex",
        flexDirection: "column",
        gap: 40,
      }}
    >
      <h2
        style={{
          margin: 0,
          fontSize: "clamp(30px, 3.6vw, 46px)",
          lineHeight: 1.12,
          letterSpacing: "-0.02em",
          fontWeight: 500,
          maxWidth: 720,
        }}
      >
        Designed for the moments when the normal path breaks.
      </h2>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
          gap: 24,
        }}
      >
        <article
          className="safeguard-card"
          onMouseEnter={() => replayPoster("A")}
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#FFFFFF",
            border: "1px solid #DCE2EE",
          }}
        >
          <svg
            key={plays.A}
            data-play={plays.A}
            className={playClass(plays.A)}
            viewBox="0 0 360 340"
            width="100%"
            aria-hidden="true"
            style={{ display: "block" }}
          >
            <defs>
              <filter id={filterA} x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.85"
                  numOctaves={2}
                  seed={3}
                  result="n"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="n"
                  scale={16}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>
            <g filter={`url(#${filterA})`} fill="none" stroke="#4A5AD9" strokeLinecap="round">
              <g className="power">
                <path d="M126 76a108 108 0 1 0 108 0" strokeWidth="22" />
                <path className="stem" d="M180 52v116" strokeWidth="22" />
              </g>
              <circle
                className="safeguard-ring"
                cx="180"
                cy="170"
                r="142"
                strokeWidth="3"
                strokeDasharray="2 9"
                style={{ transformOrigin: "180px 170px" }}
              />
            </g>
            <g className="takeover">
              <g filter={`url(#${filterA})`} fill="#4A5AD9">
                <circle cx="180" cy="122" r="28" />
                <path d="M134 196c0-30 20-44 46-44s46 14 46 44z" />
              </g>
            </g>
            <path
              className="manual"
              d="M132 214h96"
              stroke="#4A5AD9"
              strokeWidth="8"
              strokeLinecap="round"
              style={{ transformOrigin: "132px 214px" }}
            />
            <path
              className="manual manual2"
              d="M132 236h66"
              stroke="#4A5AD9"
              strokeWidth="8"
              strokeLinecap="round"
              style={{ transformOrigin: "132px 236px" }}
            />
          </svg>
          <div
            style={{
              background: "#EEF1F8",
              padding: 28,
              display: "flex",
              flexDirection: "column",
              gap: 14,
              flexGrow: 1,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: 28,
                lineHeight: 1.1,
                fontWeight: 400,
                textTransform: "uppercase",
              }}
            >
              When the AI is unavailable.
            </h3>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>
              The incident still reaches the authority, marked for manual review. A circuit breaker
              stops repeated calls to a failing provider.
            </p>
          </div>
        </article>

        <article
          className="safeguard-card"
          onMouseEnter={() => replayPoster("B")}
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#4A5AD9",
            color: "#FFFFFF",
          }}
        >
          <svg
            key={plays.B}
            data-play={plays.B}
            className={playClass(plays.B)}
            viewBox="0 0 360 340"
            width="100%"
            aria-hidden="true"
            style={{ display: "block", background: "#5867DE" }}
          >
            <defs>
              <filter id={filterB} x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.85"
                  numOctaves={2}
                  seed={8}
                  result="n"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="n"
                  scale={14}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>
            <g
              filter={`url(#${filterB})`}
              fill="none"
              stroke="#FFFFFF"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M-10 70C90 70 90 170 190 170" strokeWidth="20" />
              <path className="loser" d="M-10 270C90 270 90 170 190 170" strokeWidth="20" />
              <circle cx="232" cy="170" r="42" strokeWidth="20" />
              <circle cx="232" cy="170" r="86" strokeWidth="3" strokeDasharray="2 9" />
              <circle cx="232" cy="170" r="122" strokeWidth="3" strokeDasharray="2 12" />
            </g>
            <g fill="none" strokeLinecap="round">
              <path
                className="won"
                pathLength={1}
                d="M-10 70C90 70 90 170 190 170"
                stroke="#F9E0B8"
                strokeWidth="10"
              />
              <path
                className="lost"
                pathLength={1}
                d="M-10 270C90 270 90 170 190 170"
                stroke="#0F1A33"
                strokeWidth="10"
              />
            </g>
            <circle
              className="core"
              cx="232"
              cy="170"
              r="25"
              fill="#F9E0B8"
              style={{ transformOrigin: "232px 170px" }}
            />
            <g className="cross" style={{ transformOrigin: "112px 208px" }}>
              <circle cx="112" cy="208" r="20" fill="#0F1A33" />
              <path
                d="M104 200l16 16M120 200l-16 16"
                stroke="#FFFFFF"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </g>
          </svg>
          <div
            style={{
              padding: 28,
              display: "flex",
              flexDirection: "column",
              gap: 14,
              flexGrow: 1,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: 28,
                lineHeight: 1.1,
                fontWeight: 400,
                textTransform: "uppercase",
              }}
            >
              When two incidents want one unit.
            </h3>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>
              Row locks and a database constraint let only one approval win. The other is told which
              unit is gone and asked to refresh the plan.
            </p>
          </div>
        </article>

        <article
          className="safeguard-card"
          onMouseEnter={() => replayPoster("C")}
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#FDF3E1",
          }}
        >
          <svg
            key={plays.C}
            data-play={plays.C}
            className={playClass(plays.C)}
            viewBox="0 0 360 340"
            width="100%"
            aria-hidden="true"
            style={{ display: "block" }}
          >
            <defs>
              <filter id={filterC} x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.85"
                  numOctaves={2}
                  seed={14}
                  result="n"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="n"
                  scale={14}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>
            <g filter={`url(#${filterC})`} stroke="#4A5AD9" strokeWidth="14">
              <circle
                className="have"
                cx="116"
                cy="106"
                r="48"
                fill="#4A5AD9"
                style={{ transformOrigin: "116px 106px" }}
              />
              <circle
                className="have have2"
                cx="244"
                cy="106"
                r="48"
                fill="#4A5AD9"
                style={{ transformOrigin: "244px 106px" }}
              />
              <circle
                className="short"
                cx="116"
                cy="234"
                r="48"
                fill="none"
                strokeDasharray="18 14"
              />
              <circle
                className="short"
                cx="244"
                cy="234"
                r="48"
                fill="none"
                strokeDasharray="18 14"
              />
            </g>
          </svg>
          <div
            style={{
              background: "#F9E0B8",
              padding: 28,
              display: "flex",
              flexDirection: "column",
              gap: 14,
              flexGrow: 1,
            }}
          >
            <h3
              style={{
                margin: 0,
                fontSize: 28,
                lineHeight: 1.1,
                fontWeight: 400,
                textTransform: "uppercase",
              }}
            >
              When there are too few units.
            </h3>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6 }}>
              The plan states the shortfall plainly, such as 2 of 4 requested. A partial dispatch
              still needs an explicit approval.
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
