import { useId, useState } from "react";
import { INCIDENT_RUN_COPY } from "./content";

export function IncidentRun() {
  const [approved, setApproved] = useState(false);
  const [runId, setRunId] = useState(0);
  const revealMaskId = useId();

  const handleAction = () => {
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
        flex: "1 1 460px",
        minWidth: 0,
        position: "relative",
        padding: "36px 40px 52px",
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
          viewBox="0 0 520 340"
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
            <mask id={revealMaskId} maskUnits="userSpaceOnUse" x="0" y="0" width="520" height="340">
              <g stroke="#FFFFFF" strokeWidth="8" fill="none">
                <path
                  className="draw"
                  pathLength={1}
                  strokeDasharray="1 1"
                  d="M267 165L342 138"
                />
                <path
                  className="draw"
                  pathLength={1}
                  strokeDasharray="1 1"
                  d="M267 165L96 198"
                />
              </g>
            </mask>
          </defs>
          <g fill="none" stroke="#C3D6EE" strokeWidth="1">
            <path d="M-10 60C70 30 130 90 210 66S350 10 430 46 500 80 540 70" />
            <path d="M-10 90C70 62 140 122 220 96S356 44 436 80 500 112 540 100" />
            <path d="M-10 124C80 100 130 150 218 130S360 82 440 116 504 144 540 136" />
            <path d="M-10 236C60 210 150 258 230 236S370 196 450 232 510 254 540 246" />
            <path d="M-10 270C60 248 150 292 236 270S366 232 446 266 510 290 540 282" />
            <path d="M-10 306C70 286 160 324 240 304S376 270 456 302 512 322 540 316" />
          </g>
          <g mask={`url(#${revealMaskId})`}>
            <g className="routes" stroke="#2F49D1" strokeWidth="2" strokeDasharray="6 5" fill="none">
              <path d="M267 165L342 138" />
              <path d="M267 165L96 198" />
            </g>
          </g>
          <circle
            className="ripple"
            cx="267"
            cy="165"
            r="14"
            fill="none"
            stroke="#B42318"
            strokeWidth="1.5"
            style={{ transformOrigin: "267px 165px" }}
          />
          <g className="seq s-incident" style={{ transformOrigin: "267px 165px" }}>
            <circle cx="267" cy="165" r="30" fill="#B42318" fillOpacity="0.12" />
            <circle cx="267" cy="165" r="17" fill="#B42318" fillOpacity="0.2" />
            <circle cx="267" cy="165" r="8" fill="#B42318" stroke="#FFFFFF" strokeWidth="2.5" />
          </g>
          <g className="seq s-hosp" style={{ transformOrigin: "342px 138px" }}>
            <g transform="translate(342 138)">
              <rect x="-13" y="-13" width="26" height="26" rx="6" fill="#0F1A33" />
              <path d="M0-7V7M-7 0H7" stroke="#FFFFFF" strokeWidth="3" />
            </g>
          </g>
          <g className="seq s-hosp" style={{ transformOrigin: "268px 274px" }}>
            <g transform="translate(268 274)">
              <rect x="-11" y="-11" width="22" height="22" rx="5" fill="#FFFFFF" stroke="#0F1A33" strokeWidth="2" />
              <path d="M0-5V5M-5 0H5" stroke="#0F1A33" strokeWidth="2.4" />
            </g>
          </g>
          <circle
            cx="96"
            cy="198"
            r="11"
            fill="none"
            stroke="#2F49D1"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <g className="seq s-unit" style={{ transformOrigin: "96px 198px" }}>
            <g className="mapunit rt">
              <g transform="translate(96 198)">
                <circle r="11" fill="#2F49D1" stroke="#FFFFFF" strokeWidth="2" />
                <path d="M-5 3L0-5 5 3Z" fill="#FFFFFF" />
              </g>
            </g>
          </g>
          <g className="mapunit amb amb1">
            <circle cx="342" cy="138" r="9" fill="#2F49D1" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M342 134v8M338 138h8" stroke="#FFFFFF" strokeWidth="2" />
          </g>
          <g className="mapunit amb amb2">
            <circle cx="342" cy="138" r="9" fill="#2F49D1" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M342 134v8M338 138h8" stroke="#FFFFFF" strokeWidth="2" />
          </g>
          <g className="landing-mono" fontSize="12" fill="#0F1A33">
            <text x="222" y="212">INC-000123</text>
            <text x="304" y="112">Railway District Hosp.</text>
            <text x="286" y="300">Central City Hosp.</text>
            <text x="62" y="228">RT-01 · FS-A</text>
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
          className="float seq f1"
          style={{
            position: "absolute",
            left: 0,
            top: 4,
            background: "#0F1A33",
            color: "#FFFFFF",
            borderRadius: 14,
            padding: "14px 20px",
            boxShadow: "0 18px 32px -16px rgba(15,26,51,0.5)",
          }}
        >
          <div style={{ fontSize: 12, color: "#C5CDE3" }}>Priority score</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span
              style={{
                fontSize: 36,
                fontWeight: 600,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              81
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#FFB4A9" }}>CRITICAL</span>
          </div>
        </div>

        <div
          className="float seq f2"
          style={{
            position: "absolute",
            right: 0,
            top: 244,
            background: "#FFFFFF",
            borderRadius: 14,
            padding: "12px 18px",
            boxShadow: "0 18px 32px -16px rgba(30,47,143,0.4)",
          }}
        >
          <div style={{ fontSize: 12, color: "#4A5670" }}>AMB-07 and AMB-08</div>
          <div style={{ fontSize: 22, fontWeight: 600 }}>0.6 km</div>
          <div style={{ fontSize: 12, color: "#4A5670" }}>
            {approved ? INCIDENT_RUN_COPY.ambNoteDispatched : INCIDENT_RUN_COPY.ambNoteAwaiting}
          </div>
        </div>

        <div
          className="float seq f3"
          style={{
            position: "absolute",
            left: 8,
            bottom: 0,
            background: "#2F49D1",
            color: "#FFFFFF",
            borderRadius: 14,
            padding: "14px 20px",
            boxShadow: "0 18px 32px -16px rgba(47,73,209,0.6)",
          }}
        >
          <div style={{ fontSize: 12, color: "#E3E8FF" }}>Nearest hospital with a free bed</div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Railway District · 30 beds</div>
        </div>
      </div>
    </div>
  );
}
