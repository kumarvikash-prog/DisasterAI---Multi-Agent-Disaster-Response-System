import { useId } from "react";
import { Link } from "react-router-dom";
import { DEMO_ENABLED } from "../../shared/config/features";
import { HERO_COPY, HERO_RIDGE_OFFSETS, NAV_LINKS, RIDGE_PATH } from "./content";
import { IncidentRun } from "./IncidentRun";

import { BrandMark } from "../../shared/components/BrandMark";

export { BrandMark };

export function TopNav() {
  return (
    <header style={{ background: "#DDEFFA" }}>
      <nav
        aria-label="Main"
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "20px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <a
          href="#top"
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
          <span style={{ fontSize: 19, fontWeight: 600, letterSpacing: "-0.01em" }}>DisasterAI</span>
        </a>

        <div className="navlinks" style={{ display: "flex", gap: 28, fontSize: 15 }}>
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              style={{
                color: "#0F1A33",
                textDecoration: "none",
                minHeight: 44,
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              {item.label}
            </a>
          ))}
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <Link
            to="/login"
            style={{
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 8,
              border: "1px solid #C9D1E2",
              background: "#FFFFFF",
              color: "#0F1A33",
              fontSize: 15,
              fontWeight: 500,
              textDecoration: "none",
            }}
          >
            Sign in
          </Link>
          {DEMO_ENABLED && (
            <Link
              to="/demo/authority"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "0 18px",
                borderRadius: 8,
                background: "#0F1A33",
                color: "#FFFFFF",
                fontSize: 15,
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              Authority demo
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}

export function Hero() {
  const ridgeId = useId();

  return (
    <section id="top" style={{ position: "relative", background: "#DDEFFA" }}>
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 700"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        <defs>
          <path id={ridgeId} d={RIDGE_PATH} />
        </defs>
        <g fill="none" stroke="#FFFFFF" strokeWidth="1.4">
          {HERO_RIDGE_OFFSETS.map((offset, idx) => (
            <use key={idx} href={`#${ridgeId}`} y={offset.y} x={offset.x} />
          ))}
        </g>
      </svg>

        <div
          style={{
            position: "relative",
            maxWidth: 1240,
            margin: "0 auto",
            padding: "48px 24px 96px",
            display: "flex",
            flexWrap: "wrap",
            gap: 44,
            alignItems: "center",
          }}
        >
          <div
            style={{
              flex: "1 1 390px",
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              gap: 26,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                background: "#FFFFFF",
                borderRadius: 999,
                padding: "8px 16px",
                fontSize: 14,
                fontWeight: 500,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: "#2F49D1",
                }}
              />
              {HERO_COPY.tagline}
            </div>

            <h1
              style={{
                margin: 0,
                fontSize: "clamp(40px, 5.4vw, 68px)",
                lineHeight: 1.06,
                letterSpacing: "-0.028em",
                fontWeight: 600,
              }}
            >
              {HERO_COPY.headlineLead}
              <span style={{ color: "#2F49D1" }}>{HERO_COPY.headlineAccent}</span>
            </h1>

            <p
              style={{
                margin: 0,
                fontSize: 19,
                lineHeight: 1.6,
                maxWidth: 520,
                color: "#33405C",
              }}
            >
              {HERO_COPY.lead}
            </p>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              {DEMO_ENABLED ? (
                <>
                  <Link
                    className="cta"
                    to="/demo/authority"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 10,
                      minHeight: 54,
                      padding: "0 24px",
                      borderRadius: 10,
                      background: "#0F1A33",
                      color: "#FFFFFF",
                      fontWeight: 500,
                      fontSize: 16,
                      textDecoration: "none",
                    }}
                  >
                    {HERO_COPY.demoCta}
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
                    href="#workflow"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      minHeight: 54,
                      padding: "0 24px",
                      borderRadius: 10,
                      background: "#FFFFFF",
                      color: "#0F1A33",
                      fontWeight: 500,
                      fontSize: 16,
                      textDecoration: "none",
                    }}
                  >
                    {HERO_COPY.followCta}
                  </a>
                </>
              ) : (
                <a
                  href="#workflow"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    minHeight: 54,
                    padding: "0 24px",
                    borderRadius: 10,
                    background: "#0F1A33",
                    color: "#FFFFFF",
                    fontWeight: 500,
                    fontSize: 16,
                    textDecoration: "none",
                  }}
                >
                  {HERO_COPY.followCta}
                </a>
              )}
            </div>

            <p
              style={{
                margin: 0,
                fontSize: 14,
                lineHeight: 1.6,
                color: "#33405C",
                maxWidth: 500,
              }}
            >
              {DEMO_ENABLED ? HERO_COPY.noteWithDemo : HERO_COPY.noteWithoutDemo}
            </p>
          </div>

          <IncidentRun />
        </div>
      </section>
  );
}
