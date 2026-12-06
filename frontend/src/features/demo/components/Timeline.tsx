import type { LogEntry } from "../engine/reducer";

export function Timeline({ log }: { log: LogEntry[] }) {
  const entries = log.slice(-9).reverse();
  const logClass = log.length < 2 ? "" : log.length % 2 === 1 ? "log-b" : "log-a";

  return (
    <section
      style={{
        flex: "1 1 420px",
        minWidth: 0,
        background: "#FFFFFF",
        border: "1px solid #DCE2EE",
        borderRadius: 20,
        padding: 24,
      }}
    >
      <h2 style={{ margin: "0 0 12px", fontSize: 20 }}>Timeline for this incident</h2>
      <ol
        key={log.length}
        className={logClass}
        aria-live="polite"
        style={{ listStyle: "none", margin: 0, padding: 0 }}
      >
        {entries.map((entry, idx) => (
          <li
            key={`${entry.time}-${idx}`}
            style={{
              display: "flex",
              gap: 12,
              padding: "10px 0",
              borderTop: "1px solid #E6EAF3",
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            <span className="landing-mono" style={{ color: "#46526B" }}>
              {entry.time}
            </span>
            <span style={{ flex: "0 0 74px", fontWeight: 600 }}>{entry.actor}</span>
            <span style={{ flex: 1, minWidth: 0 }}>{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
