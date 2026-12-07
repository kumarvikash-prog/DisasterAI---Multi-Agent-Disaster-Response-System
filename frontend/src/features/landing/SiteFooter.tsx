import { Link } from "react-router-dom";
import { DEMO_ENABLED } from "../../shared/config/features";
import { BrandMark } from "./Hero";
import { FOOTER_LINKS, PROJECT_LINKS, type ProjectLinks } from "./content";

export function SiteFooter({
  demoEnabled = DEMO_ENABLED,
  projectLinks = PROJECT_LINKS,
}: {
  demoEnabled?: boolean;
  projectLinks?: ProjectLinks;
}) {
  const hasProjectColumn = Boolean(projectLinks.repoUrl || projectLinks.contactUrl);

  return (
    <footer
      style={{
        position: "relative",
        background: "#0F1A33",
        color: "#FFFFFF",
        borderTop: "1px solid #2C3857",
      }}
    >
      <div
        className={`foot-grid${hasProjectColumn ? " has-project" : ""}`}
        style={{ maxWidth: 1200, margin: "0 auto", padding: "64px 24px 48px" }}
      >
        <div
          className="foot-brand"
          style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BrandMark dark />
            <span style={{ fontSize: 19, fontWeight: 600, letterSpacing: "-0.01em" }}>
              DisasterAI
            </span>
          </div>
          <p
            style={{
              margin: 0,
              maxWidth: 360,
              fontSize: 15,
              lineHeight: 1.65,
              color: "#C5CDE3",
            }}
          >
            Disaster response coordination, built around human approval.
          </p>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              maxWidth: 360,
              padding: "14px 16px",
              border: "1px solid #3B4A78",
              borderRadius: 14,
              background: "rgba(255, 255, 255, 0.05)",
            }}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{ flex: "none" }}
            >
              <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
            </svg>
            <span style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.5 }}>
              Not an emergency service. In India, call 112.
            </span>
          </div>
        </div>

        <nav aria-label="On this page" style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 15, fontWeight: 600, paddingBottom: 8 }}>On this page</div>
          {FOOTER_LINKS.onThisPage.map((item) => (
            <a key={item.href} className="fl" href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <nav aria-label="Try it" style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 15, fontWeight: 600, paddingBottom: 8 }}>Try it</div>
          <Link className="fl" to="/login">
            Sign in
          </Link>
          {demoEnabled && (
            <Link className="fl" to={FOOTER_LINKS.tryIt.demo.to}>
              {FOOTER_LINKS.tryIt.demo.label}
            </Link>
          )}
          <a className="fl" href={FOOTER_LINKS.tryIt.top.href}>
            {FOOTER_LINKS.tryIt.top.label}
          </a>
        </nav>

        {hasProjectColumn && (
          <nav aria-label="Project" style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 15, fontWeight: 600, paddingBottom: 8 }}>Project</div>
            {projectLinks.repoUrl && (
              <a
                className="fl"
                href={projectLinks.repoUrl}
                target="_blank"
                rel="noreferrer"
              >
                Source code
              </a>
            )}
            {projectLinks.contactUrl && (
              <a
                className="fl"
                href={projectLinks.contactUrl}
                target="_blank"
                rel="noreferrer"
              >
                Contact
              </a>
            )}
          </nav>
        )}
      </div>

      <div style={{ borderTop: "1px solid #2C3857" }}>
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "20px 24px 28px",
            fontSize: 13,
            lineHeight: 1.6,
            color: "#C5CDE3",
          }}
        >
          © 2026 DisasterAI. Every incident, unit and hospital shown is synthetic.
        </div>
      </div>
    </footer>
  );
}
