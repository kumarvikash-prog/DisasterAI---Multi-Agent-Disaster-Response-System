export function AdvisorDiagram() {
  return (
    <section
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
          flexWrap: "wrap",
          gap: 56,
          alignItems: "center",
        }}
      >
        <div
          style={{
            flex: "1 1 360px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          <h2
            style={{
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
          <p
            style={{
              margin: 0,
              fontSize: 17,
              lineHeight: 1.65,
              color: "#46526B",
              maxWidth: 460,
            }}
          >
            One language model call reads the report. It can suggest hazards, urgency, risk flags,
            unit counts and a summary, and nothing else. It cannot write to the database, choose a
            specific unit or approve anything.
          </p>
          <p
            style={{
              margin: 0,
              fontSize: 17,
              lineHeight: 1.65,
              color: "#46526B",
              maxWidth: 460,
            }}
          >
            Its output is validated against a strict schema, counts are clamped, and report text
            is treated as data rather than instructions.
          </p>
        </div>

        <figure style={{ flex: "1 1 420px", minWidth: 0, margin: 0 }}>
          <svg
            viewBox="0 0 560 540"
            width="100%"
            role="img"
            aria-label="Diagram: human approval at the centre, surrounded by AI analysis, priority rules, allocation, hospital capacity, audit trail and citizen status"
          >
            <g fill="none" stroke="#9AA6C4" strokeWidth="1">
              <circle cx="280" cy="270" r="250" />
              <ellipse cx="280" cy="270" rx="92" ry="250" />
              <ellipse cx="280" cy="270" rx="92" ry="250" transform="rotate(60 280 270)" />
              <ellipse cx="280" cy="270" rx="92" ry="250" transform="rotate(120 280 270)" />
            </g>
            <circle cx="280" cy="270" r="76" fill="#0F1A33" />
            <g fontFamily="IBM Plex Sans, sans-serif" fontSize="17" textAnchor="middle" fill="#0F1A33">
              <g fill="#FFFFFF" fontWeight="600">
                <text x="280" y="266">Human</text>
                <text x="280" y="288">approval</text>
              </g>
              <g stroke="#FFFFFF" strokeWidth="9" paintOrder="stroke">
                <text x="280" y="72">AI analysis</text>
                <text x="450" y="170">Priority rules</text>
                <text x="450" y="374">Allocation</text>
                <text x="280" y="480">Hospital capacity</text>
                <text x="110" y="374">Audit trail</text>
                <text x="110" y="170">Citizen status</text>
              </g>
            </g>
          </svg>
          <figcaption style={{ textAlign: "right", fontSize: 13, color: "#4A5670" }}>
            Fig. A: one incident, one decision point
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
