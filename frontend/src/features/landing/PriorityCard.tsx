import { useEffect, useId, useRef, useState } from "react";
import { computePriority } from "../../shared/domain/priority";
import type { PriorityLevel, Urgency } from "../../shared/domain/types";

const URGENCY_OPTIONS: ReadonlyArray<{ label: string; value: Urgency }> = [
  { label: "Low", value: "LOW" },
  { label: "Medium", value: "MEDIUM" },
  { label: "High", value: "HIGH" },
  { label: "Critical", value: "CRITICAL" },
];

const LEVEL_BADGE_STYLES: Record<PriorityLevel, { bg: string; fg: string }> = {
  CRITICAL: { bg: "#B42318", fg: "#FFFFFF" },
  HIGH: { bg: "#F9E0B8", fg: "#0F1A33" },
  MEDIUM: { bg: "#DDEFFA", fg: "#0F1A33" },
  LOW: { bg: "#E6EAF3", fg: "#0F1A33" },
};

const SHOWCASE_DURATION_MS = 4200;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function lerpRounded(from: number, to: number, t: number): number {
  return Math.round(from + (to - from) * easeOutCubic(Math.min(1, Math.max(0, t))));
}

function getShowcaseFrame(elapsedMs: number): { people: number; urgency: Urgency } {
  if (elapsedMs < 900) {
    return { people: lerpRounded(4, 28, elapsedMs / 900), urgency: "LOW" };
  }
  if (elapsedMs < 1850) {
    return { people: lerpRounded(28, 58, (elapsedMs - 900) / 950), urgency: "MEDIUM" };
  }
  if (elapsedMs < 2800) {
    return { people: lerpRounded(58, 92, (elapsedMs - 1850) / 950), urgency: "HIGH" };
  }
  if (elapsedMs < 3550) {
    return { people: lerpRounded(92, 115, (elapsedMs - 2800) / 750), urgency: "CRITICAL" };
  }
  if (elapsedMs < SHOWCASE_DURATION_MS) {
    return { people: lerpRounded(115, 15, (elapsedMs - 3550) / 650), urgency: "CRITICAL" };
  }
  return { people: 15, urgency: "CRITICAL" };
}

export function PriorityCard() {
  const [prefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [peopleCount, setPeopleCount] = useState(15);
  const [urgency, setUrgency] = useState<Urgency>("CRITICAL");
  const [inView, setInView] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  const cardRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const hasPlayedRef = useRef(false);
  const userControlledRef = useRef(false);
  const sliderId = useId();

  useEffect(() => {
    if (prefersReducedMotion || inView) {
      return;
    }
    const el = cardRef.current;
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
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, prefersReducedMotion]);

  useEffect(() => {
    if (!inView || prefersReducedMotion || hasPlayedRef.current || userControlledRef.current) {
      return;
    }
    hasPlayedRef.current = true;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (userControlledRef.current) {
        return;
      }
      if (startTime === null) {
        startTime = now;
        setIsAnimating(true);
      }
      const elapsed = now - startTime;
      const frame = getShowcaseFrame(elapsed);
      setPeopleCount(frame.people);
      setUrgency(frame.urgency);

      if (elapsed < SHOWCASE_DURATION_MS) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setIsAnimating(false);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [inView, prefersReducedMotion]);

  const stopShowcaseForManualInput = () => {
    userControlledRef.current = true;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsAnimating(false);
  };

  const { score, level, parts } = computePriority({
    hazards: ["BUILDING_COLLAPSE"],
    peopleCount,
    urgency,
    riskFlags: ["TRAPPED_PEOPLE", "INJURIES"],
  });

  const badge = LEVEL_BADGE_STYLES[level];

  return (
    <article
      ref={cardRef}
      data-animating={isAnimating ? "true" : "false"}
      style={{
        background: "linear-gradient(180deg, #FFFFFF 0%, #E6EDF8 100%)",
        border: "1px solid #DCE2EE",
        borderRadius: 20,
        padding: "clamp(24px, 4vw, 48px)",
        display: "flex",
        flexDirection: "column",
        gap: 18,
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
        PRIORITY SCORING
      </div>
      <h2
        style={{
          margin: 0,
          fontSize: 30,
          lineHeight: 1.2,
          fontWeight: 600,
          letterSpacing: "-0.01em",
        }}
      >
        “Why is this incident ranked above the others?”
      </h2>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: "#46526B" }}>
        Priority is a fixed formula, not a model's opinion: 35% hazard, 30% people, 25% urgency,
        10% risk flags. Change the inputs and watch it recalculate.
      </p>

      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 14,
          padding: 22,
          display: "flex",
          flexDirection: "column",
          gap: 18,
          boxShadow: "0 16px 32px -24px rgba(30,47,143,0.45)",
          marginTop: 8,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <span
              style={{
                fontSize: 52,
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
                lineHeight: 1,
              }}
            >
              {score}
            </span>
            <span
              key={level}
              className={`lvl-${level}`}
              style={{
                display: "inline-block",
                fontSize: 13,
                fontWeight: 600,
                borderRadius: 999,
                padding: "5px 12px",
                background: badge.bg,
                color: badge.fg,
              }}
            >
              {level}
            </span>
          </div>
          <span style={{ fontSize: 13, color: "#4A5670" }}>out of 100</span>
        </div>

        <div
          aria-hidden="true"
          style={{
            display: "flex",
            height: 12,
            borderRadius: 6,
            overflow: "hidden",
            background: "#E6EAF3",
          }}
        >
          <div className="seg" style={{ width: `${parts.hazard}%`, background: "#0F1A33" }} />
          <div className="seg" style={{ width: `${parts.people}%`, background: "#2F49D1" }} />
          <div className="seg" style={{ width: `${parts.urgency}%`, background: "#8C9BF5" }} />
          <div className="seg" style={{ width: `${parts.risk}%`, background: "#E8A33D" }} />
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 10,
            fontSize: 13,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span
              aria-hidden="true"
              style={{ width: 10, height: 10, background: "#0F1A33", borderRadius: 3 }}
            />
            Collapse {parts.hazard.toFixed(1)}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span
              aria-hidden="true"
              style={{ width: 10, height: 10, background: "#2F49D1", borderRadius: 3 }}
            />
            People {parts.people.toFixed(1)}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span
              aria-hidden="true"
              style={{ width: 10, height: 10, background: "#8C9BF5", borderRadius: 3 }}
            />
            Urgency {parts.urgency.toFixed(1)}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span
              aria-hidden="true"
              style={{ width: 10, height: 10, background: "#E8A33D", borderRadius: 3 }}
            />
            Two risk flags {parts.risk.toFixed(1)}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <label
            htmlFor={sliderId}
            style={{ fontSize: 14, fontWeight: 500, fontVariantNumeric: "tabular-nums" }}
          >
            People affected: {peopleCount}
          </label>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={120}
            step={1}
            value={peopleCount}
            onPointerDown={stopShowcaseForManualInput}
            onKeyDown={stopShowcaseForManualInput}
            onChange={(e) => {
              stopShowcaseForManualInput();
              setPeopleCount(Number(e.target.value));
            }}
            style={{ width: "100%", height: 44, accentColor: "#2F49D1" }}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Urgency</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(84px, 1fr))",
              gap: 6,
            }}
          >
            {URGENCY_OPTIONS.map((item) => {
              const selected = urgency === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  className="urgency-btn"
                  onClick={() => {
                    stopShowcaseForManualInput();
                    setUrgency(item.value);
                  }}
                  aria-pressed={selected}
                  style={{
                    minHeight: 44,
                    borderRadius: 8,
                    border: "1.5px solid #0F1A33",
                    background: selected ? "#0F1A33" : "#FFFFFF",
                    color: selected ? "#FFFFFF" : "#0F1A33",
                    fontSize: 13,
                    fontWeight: 500,
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ fontSize: 12, color: "#4A5670" }}>
          75 and above is Critical, 50 High, 25 Medium, otherwise Low. The authority can override
          with a recorded reason.
        </div>
      </div>
    </article>
  );
}
