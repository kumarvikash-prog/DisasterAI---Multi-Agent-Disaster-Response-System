import { useId } from "react";
import { Link } from "react-router-dom";
import { BrandMark } from "../../landing/Hero";
import { DEMO_RIDGE_OFFSETS, DEMO_RIDGE_PATH } from "../content";

export function DemoHeader({ onReset }: { onReset: () => void }) {
  const ridgeId = useId();

  return (
    <header style={{ position: "relative", background: "#DDEFFA" }}>
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 300"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        <defs>
          <path id={ridgeId} d={DEMO_RIDGE_PATH} />
        </defs>
        <g fill="none" stroke="#FFFFFF" strokeWidth="1.4">
          {DEMO_RIDGE_OFFSETS.map((offset, idx) => (
            <use key={idx} href={`#${ridgeId}`} y={offset.y} x={offset.x} />
          ))}
        </g>
      </svg>

      <div
        style={{
          position: "relative",
          maxWidth: 1320,
          margin: "0 auto",
          padding: "20px 24px 48px",
          display: "flex",
          flexDirection: "column",
          gap: 36,
        }}
      >
        <nav
          aria-label="Main"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <Link
            to="/"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              textDecoration: "none",
              color: "#0F1A33",
              minHeight: 44,
            }}
          >
            <BrandMark />
            <span style={{ fontSize: 19, fontWeight: 600 }}>DisasterAI</span>
          </Link>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <span
              style={{
                background: "#F9E0B8",
                borderRadius: 999,
                padding: "8px 14px",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Synthetic data · nothing is dispatched
            </span>
            <button
              type="button"
              onClick={onReset}
              style={{
                minHeight: 44,
                padding: "0 18px",
                borderRadius: 8,
                border: "1.5px solid #0F1A33",
                background: "#FFFFFF",
                color: "#0F1A33",
                fontSize: 14,
                fontWeight: 500,
              }}
            >
              Reset demo
            </button>
            <Link
              to="/login"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 8,
                border: "1.5px solid #2F49D1",
                background: "#FFFFFF",
                color: "#1E2F8F",
                fontSize: 14,
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Sign in
            </Link>
            <Link
              to="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "0 18px",
                borderRadius: 8,
                background: "#0F1A33",
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              Back to overview
            </Link>
          </div>
        </nav>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "24px 64px",
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          <h1
            style={{
              margin: 0,
              flex: "1 1 560px",
              fontSize: "clamp(36px, 4.6vw, 58px)",
              lineHeight: 1.08,
              letterSpacing: "-0.025em",
              fontWeight: 600,
            }}
          >
            One emergency, start to finish.{" "}
            <span style={{ color: "#2F49D1" }}>You are the authority.</span>
          </h1>
          <p
            style={{
              margin: 0,
              flex: "1 1 340px",
              maxWidth: 460,
              fontSize: 17,
              lineHeight: 1.65,
              color: "#33405C",
            }}
          >
            Each of the eight steps tells you what you are looking at, what the system is doing and
            what you can change. Everything stays in this browser tab.
          </p>
        </div>
      </div>
    </header>
  );
}
