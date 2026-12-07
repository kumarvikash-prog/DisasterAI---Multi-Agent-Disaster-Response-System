import { useCallback, useEffect, useId, useRef, useState } from "react";
import { INCIDENT_RUN_COPY } from "./content";

const AUTO_APPROVE_DELAY_MS = 4200;
const AUTO_RESET_DELAY_MS = 4400;

export function IncidentRun() {
  const [prefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [approved, setApproved] = useState(false);
  const [runId, setRunId] = useState(0);
  const [scoreDisplay, setScoreDisplay] = useState(81);
  const userControlledRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const revealMaskId = useId();
  const gridPatternId = useId();

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || typeof window.requestAnimationFrame !== "function") {
      return;
    }
    let rafId: number | null = null;
    const delayTimer = window.setTimeout(() => {
      const start = performance.now();
      const duration = 750;
      const from = 24;
      const to = 81;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setScoreDisplay(Math.round(from + (to - from) * eased));
        if (t < 1) {
          rafId = window.requestAnimationFrame(tick);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, 1150);

    return () => {
      window.clearTimeout(delayTimer);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [prefersReducedMotion, runId]);

  useEffect(() => {
    if (prefersReducedMotion || userControlledRef.current) {
      return;
    }

    const approveTimer = window.setTimeout(() => {
      if (!userControlledRef.current) {
        setApproved(true);
      }
    }, AUTO_APPROVE_DELAY_MS);
    timersRef.current.push(approveTimer);

    const resetTimer = window.setTimeout(() => {
      if (!userControlledRef.current) {
        setApproved(false);
        setRunId((prev) => prev + 1);
      }
    }, AUTO_APPROVE_DELAY_MS + AUTO_RESET_DELAY_MS);
    timersRef.current.push(resetTimer);

    return clearTimers;
  }, [clearTimers, prefersReducedMotion, runId]);

  const handleAction = () => {
    userControlledRef.current = true;
    clearTimers();
    if (approved) {
      setApproved(false);
      setRunId((prev) => prev + 1);
    } else {
      setApproved(true);
    }
  };

  return (
    <div
      key={runId}
      className={`console hero run${approved ? " approved" : ""}`}
      style={{
        flex: "1.25 1 540px",
        minWidth: 0,
        position: "relative",
        padding: "28px 34px 36px",
      }}
    >
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 20,
          padding: 12,
          boxShadow: "0 30px 60px -24px rgba(30,47,143,0.35)",
        }}
      >
        <svg
          viewBox="0 0 560 410"
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: 12,
            background: "#EAF2FB",
          }}
          role="img"
          aria-label={INCIDENT_RUN_COPY.mapAriaLabel}
        >
          <defs>
            <pattern
              id={gridPatternId}
              width="56"
              height="56"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 56 0 L 0 0 0 56"
                fill="none"
                stroke="#D4E3F6"
                strokeWidth="0.7"
              />
            </pattern>
            <mask id={revealMaskId} maskUnits="userSpaceOnUse" x="0" y="0" width="560" height="410">
              <g stroke="#FFFFFF" strokeWidth="10" fill="none">
                <path
                  className="draw"
                  pathLength={1}
                  strokeDasharray="1 1"
                  d="M286 188L384 134"
                />
                <path
                  className="draw"
                  pathLength={1}
                  strokeDasharray="1 1"
                  d="M286 188L86 232"
                />
                <path
                  className="draw"
                  pathLength={1}
                  strokeDasharray="1 1"
                  d="M286 188L278 332"
                />
              </g>
            </mask>
          </defs>

          <rect width="560" height="410" fill={`url(#${gridPatternId})`} opacity="0.65" />

          {/* Canal and topographic contours */}
          <path
            d="M424 -10 C412 84 468 150 444 246 S386 350 412 422"
            fill="none"
            stroke="#C9DDF4"
            strokeWidth="16"
            strokeLinecap="round"
            opacity="0.55"
          />
          <g fill="none" stroke="#C3D6EE" strokeWidth="1">
            <path d="M-10 58C74 26 150 92 238 64S380 8 468 46 520 82 574 68" />
            <path d="M-10 98C78 66 156 128 244 100S388 46 472 84 522 118 574 104" />
            <path d="M-10 142C86 112 146 168 242 142S390 88 474 126 526 158 574 146" />
            <path d="M-10 278C68 250 164 300 250 276S396 234 480 270 532 296 574 286" />
            <path d="M-10 318C68 294 166 340 258 316S396 276 480 310 532 336 574 326" />
            <path d="M-10 362C76 340 174 382 264 358S404 322 486 354 536 376 574 368" />
          </g>

          {/* Arterial road corridors */}
          <g fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" opacity="0.82">
            <path d="M-10 248 Q138 224 286 188 T574 96" />
            <path d="M242 -10 Q278 106 286 188 T322 422" />
            <path d="M98 -10 Q210 112 286 188 T516 330" />
          </g>

          {/* Candidate backup route compared and bypassed (1.9 km) */}
          <g className="seq s-unit" style={{ transformOrigin: "476px 212px" }}>
            <path
              d="M286 188L476 212"
              fill="none"
              stroke="#9AA6C4"
              strokeWidth="1.5"
              strokeDasharray="4 5"
              opacity="0.7"
            />
            <circle cx="476" cy="212" r="7" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.8" />
            <circle cx="476" cy="212" r="2.5" fill="#64748B" />
          </g>

          {/* Active unit & hospital routes */}
          <g mask={`url(#${revealMaskId})`}>
            <g
              className="routes route-active"
              stroke="#2F49D1"
              strokeWidth="2.2"
              strokeDasharray="6 5"
              fill="none"
            >
              <path d="M286 188L384 134" />
              <path d="M286 188L86 232" />
            </g>
            <path
              d="M286 188L278 332"
              stroke="#9AA6C4"
              strokeWidth="1.4"
              strokeDasharray="3 5"
              fill="none"
            />
          </g>

          {/* Incident perimeter & rotating radar ring */}
          <circle
            className="ripple"
            cx="286"
            cy="188"
            r="16"
            fill="none"
            stroke="#B42318"
            strokeWidth="1.5"
            style={{ transformOrigin: "286px 188px" }}
          />
          <circle
            className="seq s-incident cordon-spin"
            cx="286"
            cy="188"
            r="46"
            fill="none"
            stroke="#E8A33D"
            strokeWidth="1.2"
            strokeDasharray="5 5"
            opacity="0.75"
            style={{ transformOrigin: "286px 188px" }}
          />
          <g className="seq s-incident" style={{ transformOrigin: "286px 188px" }}>
            <circle cx="286" cy="188" r="32" fill="#B42318" fillOpacity="0.12" />
            <circle cx="286" cy="188" r="18" fill="#B42318" fillOpacity="0.22" />
            <circle cx="286" cy="188" r="8.5" fill="#B42318" stroke="#FFFFFF" strokeWidth="2.5" />
          </g>

          {/* Primary hospital */}
          <g className="seq s-hosp" style={{ transformOrigin: "384px 134px" }}>
            <g transform="translate(384 134)">
              <rect x="-13" y="-13" width="26" height="26" rx="6" fill="#0F1A33" />
              <path d="M0-7V7M-7 0H7" stroke="#FFFFFF" strokeWidth="3" />
            </g>
          </g>

          {/* Secondary hospital */}
          <g className="seq s-hosp" style={{ transformOrigin: "278px 332px" }}>
            <g transform="translate(278 332)">
              <rect
                x="-11"
                y="-11"
                width="22"
                height="22"
                rx="5"
                fill="#FFFFFF"
                stroke="#0F1A33"
                strokeWidth="2"
              />
              <path d="M0-5V5M-5 0H5" stroke="#0F1A33" strokeWidth="2.4" />
            </g>
          </g>

          {/* Origin station outline for RT-01 */}
          <circle
            cx="86"
            cy="232"
            r="11"
            fill="none"
            stroke="#2F49D1"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />

          {/* Dispatchable units */}
          <g className="seq s-unit" style={{ transformOrigin: "86px 232px" }}>
            <g className="mapunit rt">
              <g transform="translate(86 232)">
                <circle r="11" fill="#2F49D1" stroke="#FFFFFF" strokeWidth="2" />
                <path d="M-5 3L0-5 5 3Z" fill="#FFFFFF" />
              </g>
            </g>
          </g>
          <g className="mapunit amb amb1">
            <circle cx="384" cy="134" r="9" fill="#2F49D1" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M384 130v8M380 134h8" stroke="#FFFFFF" strokeWidth="2" />
          </g>
          <g className="mapunit amb amb2">
            <circle cx="384" cy="134" r="9" fill="#2F49D1" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M384 130v8M380 134h8" stroke="#FFFFFF" strokeWidth="2" />
          </g>

          {/* Top-right sector telemetry chip inside map */}
          <g className="landing-mono" fontSize="10" fill="#46526B">
            <rect
              x="368"
              y="14"
              width="178"
              height="24"
              rx="6"
              fill="#FFFFFF"
              fillOpacity="0.88"
              stroke="#D0E0F4"
            />
            <text x="380" y="30">SECTOR 04 · 23.2672°N</text>
          </g>

          {/* Scale bar bottom-left */}
          <g className="landing-mono" fontSize="10" fill="#46526B">
            <path d="M18 386v4h56v-4" fill="none" stroke="#46526B" strokeWidth="1.4" />
            <text x="18" y="379">0.5 km</text>
          </g>

          {/* Map annotations & distance badges */}
          <g
            className="landing-mono"
            fontSize="11.5"
            fill="#0F1A33"
            stroke="#EAF2FB"
            strokeWidth="4"
            paintOrder="stroke"
          >
            <text x="242" y="250" fontWeight="500">INC-000123</text>
            <text x="336" y="108">Railway District Hosp.</text>
            <text x="210" y="362">Central City Hosp.</text>
            <text x="54" y="262">RT-01 · FS-A</text>
            <text x="434" y="232" fill="#46526B">MT-02 · FS-B</text>
            <text x="166" y="195" fill="#1E2F8F" fontSize="10.5">1.3 km</text>
            <text x="318" y="142" fill="#1E2F8F" fontSize="10.5">0.6 km</text>
            <text x="376" y="192" fill="#46526B" fontSize="10">1.9 km alt</text>
          </g>
        </svg>

        <ol
          aria-label="Pipeline progress"
          style={{
            listStyle: "none",
            margin: 0,
            padding: "14px 8px 0",
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            gap: 6,
            fontSize: 12,
            color: "#4A5670",
          }}
        >
          {[
            { cls: "t1", label: "Report", fill: "#0F1A33" },
            { cls: "t2", label: "Analysis", fill: "#0F1A33" },
            { cls: "t3", label: "Priority", fill: "#0F1A33" },
            { cls: "t4", label: "Plan", fill: "#0F1A33" },
            {
              cls: "t5",
              label: approved ? "Dispatched" : "Approval",
              fill: approved ? "#0F1A33" : "#E8A33D",
            },
          ].map((step) => (
            <li
              key={step.cls}
              style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}
            >
              <span
                aria-hidden="true"
                style={{
                  display: "block",
                  height: 4,
                  borderRadius: 4,
                  background: "#E6EAF3",
                  overflow: "hidden",
                }}
              >
                <span
                  className={`fill ${step.cls}`}
                  style={{ display: "block", height: "100%", background: step.fill }}
                />
              </span>
              <span>{step.label}</span>
            </li>
          ))}
        </ol>

        <div style={{ padding: "14px 8px 0" }}>
          <div style={{ fontSize: 13, color: "#4A5670" }}>{INCIDENT_RUN_COPY.scenarioLabel}</div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>{INCIDENT_RUN_COPY.scenarioTitle}</div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "center",
            padding: "12px 8px 8px",
          }}
        >
          <div
            aria-live="polite"
            style={{
              fontSize: 13,
              fontWeight: 500,
              background: approved ? "#DDEFFA" : "#F9E0B8",
              borderRadius: 999,
              padding: "7px 14px",
            }}
          >
            {approved ? INCIDENT_RUN_COPY.dispatchedChip : INCIDENT_RUN_COPY.awaitingChip}
          </div>
          <button
            type="button"
            className="approve"
            onClick={handleAction}
            style={{
              minHeight: 44,
              padding: "0 18px",
              borderRadius: 10,
              border: "1.5px solid #0F1A33",
              background: approved ? "#FFFFFF" : "#0F1A33",
              color: approved ? "#0F1A33" : "#FFFFFF",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {approved ? INCIDENT_RUN_COPY.resetButton : INCIDENT_RUN_COPY.approveButton}
          </button>
        </div>
      </div>

      <div className="floats">
        <div
          className="float float-card seq f1"
          style={{
            position: "absolute",
            left: 0,
            top: 4,
            minWidth: "min(214px, 100%)",
            background: "#FFFFFF",
            color: "#0F1A33",
            borderRadius: 16,
            border: "1px solid #DCE2EE",
            padding: "14px 18px",
            boxShadow: "0 20px 36px -16px rgba(30, 47, 143, 0.3)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span
                className="prio-dot"
                aria-hidden="true"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: "#B42318",
                  display: "inline-block",
                }}
              />
              <span style={{ fontSize: 12, color: "#4A5670", fontWeight: 500 }}>
                Priority score
              </span>
            </div>
            <span
              className="landing-mono"
              style={{ fontSize: 11, color: "#46526B" }}
            >
              /100
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ position: "relative", width: 42, height: 42, flex: "none" }} aria-hidden="true">
              <svg width="42" height="42" viewBox="0 0 42 42" style={{ transform: "rotate(-90deg)" }}>
                <circle
                  cx="21"
                  cy="21"
                  r="17"
                  fill="none"
                  stroke="#E6EAF3"
                  strokeWidth="4"
                />
                <circle
                  className="prio-arc"
                  cx="21"
                  cy="21"
                  r="17"
                  fill="none"
                  stroke="#B42318"
                  strokeWidth="4"
                  strokeLinecap="round"
                  pathLength={1}
                  strokeDasharray="1 1"
                  strokeDashoffset={0.19}
                />
              </svg>
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
              <span
                style={{
                  fontSize: 34,
                  lineHeight: 1,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  letterSpacing: "-0.02em",
                }}
              >
                {scoreDisplay}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: "0.04em",
                  color: "#B42318",
                  background: "#FEECEB",
                  border: "1px solid rgba(180, 35, 24, 0.24)",
                  padding: "3px 8px",
                  borderRadius: 999,
                }}
              >
                CRITICAL
              </span>
            </div>
          </div>
        </div>

        <div
          className={`float float-card seq f2${approved ? " float-dispatched" : ""}`}
          style={{
            position: "absolute",
            right: 0,
            top: 292,
            background: "#FFFFFF",
            borderRadius: 16,
            border: "1px solid #DCE2EE",
            padding: "13px 18px",
            boxShadow: "0 20px 36px -16px rgba(30, 47, 143, 0.35)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "#4A5670" }}>
            <span
              aria-hidden="true"
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                background: approved ? "#2F49D1" : "#E8A33D",
              }}
            />
            <span>AMB-07 and AMB-08</span>
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>
            0.6 km
          </div>
          <div style={{ fontSize: 12, color: "#4A5670" }}>
            {approved ? INCIDENT_RUN_COPY.ambNoteDispatched : INCIDENT_RUN_COPY.ambNoteAwaiting}
          </div>
        </div>
      </div>
    </div>
  );
}
