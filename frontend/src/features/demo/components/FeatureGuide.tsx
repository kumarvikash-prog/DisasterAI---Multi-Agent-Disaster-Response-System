import { FEATURE_GUIDE } from "../content";

export function FeatureGuide() {
  return (
    <section
      style={{
        maxWidth: 1100,
        margin: "0 auto",
        padding: "24px 24px 96px",
        display: "flex",
        flexWrap: "wrap",
        gap: 48,
        alignItems: "flex-start",
        width: "100%",
      }}
    >
      <div
        style={{
          flex: "1 1 280px",
          display: "flex",
          flexDirection: "column",
          gap: 14,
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
          FEATURE GUIDE
        </div>
        <h2
          style={{
            margin: 0,
            fontSize: "clamp(28px, 3.4vw, 42px)",
            lineHeight: 1.15,
            fontWeight: 600,
            letterSpacing: "-0.02em",
          }}
        >
          Everything an authority can do
        </h2>
        <p style={{ margin: 0, lineHeight: 1.65, color: "#46526B" }}>
          Each action, when it is allowed and what it changes.
        </p>
      </div>

      <ol
        style={{
          flex: "2 1 560px",
          minWidth: 0,
          listStyle: "none",
          margin: 0,
          padding: "0 0 0 28px",
          borderLeft: "2px solid #46526B",
          display: "flex",
          flexDirection: "column",
          gap: 36,
        }}
      >
        {FEATURE_GUIDE.map((item) => (
          <li
            key={item.title}
            style={{ position: "relative", display: "flex", flexDirection: "column", gap: 10 }}
          >
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: -37,
                top: 4,
                width: 12,
                height: 12,
                borderRadius: 999,
                background: "#0F1A33",
                border: "2px solid #F6F8FC",
                boxShadow: "0 0 0 5px #DDE3F0",
              }}
            />
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: 21 }}>{item.title}</h3>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  background: item.tag === "Planned extension" ? "#F9E0B8" : "#DDEFFA",
                  borderRadius: 999,
                  padding: "5px 12px",
                }}
              >
                {item.tag}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}>{item.what}</p>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: "#46526B" }}>
              <strong>Allowed:</strong> {item.when} <strong>Changes:</strong> {item.effect}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
