import { useId } from "react";
import { Link } from "react-router-dom";
import { DEMO_ENABLED } from "../../shared/config/features";
import { CLOSING_RIDGE_OFFSETS, RIDGE_PATH } from "./content";
import { QueuePreview } from "./QueuePreview";

const CHECK_ITEMS = ["No sign-in", "Read-only", "Synthetic data only"] as const;

export function ClosingBand({ demoEnabled = DEMO_ENABLED }: { demoEnabled?: boolean }) {
  const ridgeId = useId();

  return (
    <section
      id="demo"
      className="dk"
      style={{
        position: "relative",
        overflow: "hidden",
        background: "#0F1A33",
        color: "#FFFFFF",
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 700"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: 640, opacity: 0.2 }}
      >
        <defs>
          <path id={ridgeId} d={RIDGE_PATH} />
        </defs>
        <g fill="none" stroke="#8C9BF5" strokeWidth="1.4">
          {CLOSING_RIDGE_OFFSETS.map((offset, idx) => (
            <use key={idx} href={`#${ridgeId}`} y={offset.y} x={offset.x} />
          ))}
        </g>
      </svg>

      {demoEnabled ? (
        <div
          className="close-grid"
          style={{
            position: "relative",
            maxWidth: 1200,
            margin: "0 auto",
            padding: "112px 24px 96px",
          }}
        >
          <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 28 }}>
            <h2
              style={{
                margin: 0,
                fontSize: "clamp(34px, 4.6vw, 58px)",
                lineHeight: 1.08,
                letterSpacing: "-0.025em",
                fontWeight: 500,
                textWrap: "balance",
              }}
            >
              Sit in the authority's chair.
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 18,
                lineHeight: 1.65,
                color: "#C5CDE3",
                maxWidth: 520,
              }}
            >
              Open a synthetic incident, read the analysis, adjust the plan, approve the dispatch
              and resolve it. Nothing you do leaves your browser.
            </p>
            <ul
              style={{
                margin: 0,
                padding: 0,
                listStyle: "none",
                display: "flex",
                flexWrap: "wrap",
                gap: "12px 28px",
              }}
            >
              {CHECK_ITEMS.map((item) => (
                <li
                  key={item}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 16,
                    color: "#FFFFFF",
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 18 18"
                    fill="none"
                    stroke="#8C9BF5"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="9" cy="9" r="7.5" />
                    <path d="M5.8 9.2l2.2 2.2 4.2-4.6" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link
                className="cta"
                to="/demo/authority"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 56,
                  padding: "0 26px",
                  borderRadius: 10,
                  background: "#FFFFFF",
                  color: "#0F1A33",
                  fontWeight: 600,
                  fontSize: 17,
                  textDecoration: "none",
                }}
              >
                Open the public demo
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M4 12L12 4M5 4h7v7" />
                </svg>
              </Link>
              <a
                className="cta ghost"
                href="#workflow"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minHeight: 56,
                  padding: "0 22px",
                  borderRadius: 10,
                  border: "1px solid #5C6B9A",
                  color: "#FFFFFF",
                  fontWeight: 500,
                  fontSize: 17,
                  textDecoration: "none",
                }}
              >
                See the eight steps
              </a>
            </div>
          </div>

          <QueuePreview />
        </div>
      ) : (
        <div
          style={{
            position: "relative",
            maxWidth: 1200,
            margin: "0 auto",
            padding: "56px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          <a
            className="cta ghost"
            href="#workflow"
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 48,
              padding: "0 22px",
              borderRadius: 10,
              border: "1px solid #5C6B9A",
              color: "#FFFFFF",
              fontWeight: 500,
              fontSize: 16,
              textDecoration: "none",
            }}
          >
            Follow one incident
          </a>
        </div>
      )}
    </section>
  );
}
