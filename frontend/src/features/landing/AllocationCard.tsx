import { useEffect, useRef, useState } from "react";
import { ALLOCATION_HOSPITAL, ALLOCATION_ROWS } from "./content";

function allocPlayClass(count: number): string {
  if (count === 0) return "";
  return count % 2 === 1 ? "alloc-play-a" : "alloc-play-b";
}

export function AllocationCard() {
  const [prefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [playCount, setPlayCount] = useState(0);
  const [inView, setInView] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);
  const sequenceStartedRef = useRef(false);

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
    if (!inView || prefersReducedMotion || sequenceStartedRef.current) {
      return;
    }
    sequenceStartedRef.current = true;
    const raf = window.requestAnimationFrame(() => {
      setPlayCount((prev) => (prev === 0 ? 1 : prev));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [inView, prefersReducedMotion]);

  const replayPlan = () => {
    if (prefersReducedMotion) {
      return;
    }
    setPlayCount((prev) => prev + 1);
  };

  return (
    <article
      ref={cardRef}
      onMouseEnter={replayPlan}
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
        ALLOCATION PLANNING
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
        “Which units should go, and to which hospital?”
      </h2>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.65, color: "#46526B" }}>
        The planner picks the nearest available units by straight-line distance and the nearest
        hospital with a free bed. Ties break by call sign, so the same inputs give the same plan.
      </p>

      <div
        data-play={playCount}
        className={allocPlayClass(playCount)}
        style={{
          background: "#FFFFFF",
          borderRadius: 14,
          overflowX: "auto",
          boxShadow: "0 16px 32px -24px rgba(30,47,143,0.45)",
          marginTop: 8,
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 14,
            fontVariantNumeric: "tabular-nums",
            minWidth: 340,
          }}
        >
          <caption style={{ textAlign: "left", padding: "18px 20px 8px", fontWeight: 600 }}>
            Recommended plan, synthetic data
          </caption>
          <thead>
            <tr style={{ textAlign: "left", color: "#4A5670", fontSize: 12 }}>
              <th scope="col" style={{ padding: "10px 20px", fontWeight: 500 }}>
                Unit
              </th>
              <th scope="col" style={{ padding: "10px 8px", fontWeight: 500 }}>
                Type
              </th>
              <th scope="col" style={{ padding: "10px 8px", fontWeight: 500 }}>
                Distance
              </th>
              <th scope="col" style={{ padding: "10px 20px 10px 8px", fontWeight: 500 }}>
                ETA (est.)
              </th>
            </tr>
          </thead>
          <tbody>
            {ALLOCATION_ROWS.map((row, idx) => (
              <tr
                key={row.unit}
                className={`alloc-row alloc-row-${idx + 1}`}
                style={{ borderTop: "1px solid #E6EAF3" }}
              >
                <td className="landing-mono" style={{ padding: "16px 20px" }}>
                  {row.unit}
                </td>
                <td style={{ padding: "16px 8px" }}>{row.type}</td>
                <td style={{ padding: "16px 8px" }}>{row.distance}</td>
                <td style={{ padding: "16px 20px 16px 8px" }}>{row.eta}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div
          className="alloc-hospital"
          style={{
            margin: "8px 12px 12px",
            border: "2px solid #2F49D1",
            borderRadius: 10,
            padding: "14px 16px",
            display: "flex",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 8,
            fontSize: 14,
          }}
        >
          <span style={{ fontWeight: 600 }}>{ALLOCATION_HOSPITAL.name}</span>
          <span>{ALLOCATION_HOSPITAL.summary}</span>
        </div>
      </div>

      <div style={{ fontSize: 13, lineHeight: 1.6, color: "#46526B" }}>
        Units are not reserved while a plan is pending. They are locked and checked again at the
        moment of approval.
      </div>
    </article>
  );
}
