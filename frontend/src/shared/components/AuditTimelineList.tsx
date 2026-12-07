export interface TimelineEntryItem {
  id?: string;
  time: string;
  titleAttr?: string;
  actor: string;
  text: string;
  quoteLabel?: string;
  quoteText?: string;
}

export function AuditTimelineList({
  title = "Timeline for this incident",
  entries,
  logKey,
  logClass = "",
  itemClassName = "",
  emptyMessage = "No audit entries recorded yet.",
}: {
  title?: string;
  entries: ReadonlyArray<TimelineEntryItem>;
  logKey?: string | number;
  logClass?: string;
  itemClassName?: string;
  emptyMessage?: string;
}) {
  return (
    <div>
      {title && <h2 style={{ margin: "0 0 12px", fontSize: 20, color: "#0F1A33" }}>{title}</h2>}
      {entries.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: "#46526B" }}>{emptyMessage}</p>
      ) : (
        <ol
          key={logKey}
          className={logClass || undefined}
          aria-live="polite"
          style={{ listStyle: "none", margin: 0, padding: 0 }}
        >
          {entries.map((entry, idx) => (
            <li
              key={entry.id ?? `${entry.time}-${idx}`}
              className={itemClassName || undefined}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                padding: "10px 6px",
                borderTop: "1px solid #E6EAF3",
                fontSize: 13,
                lineHeight: 1.5,
              }}
            >
              <div style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
                <span
                  title={entry.titleAttr}
                  style={{
                    fontFamily: "var(--font-dai-mono)",
                    color: "#46526B",
                    flexShrink: 0,
                  }}
                >
                  {entry.time}
                </span>
                <span style={{ flex: "0 0 74px", fontWeight: 600, color: "#0F1A33" }}>
                  {entry.actor}
                </span>
                <span style={{ flex: 1, minWidth: 0, color: "#33405C" }}>{entry.text}</span>
              </div>
              {entry.quoteLabel && entry.quoteText && (
                <p
                  style={{
                    margin: "4px 0 0 86px",
                    padding: "6px 10px",
                    background: "#F1F4FA",
                    borderLeft: "2px solid #9AA5B8",
                    borderRadius: 4,
                    fontSize: 12,
                    color: "#0F1A33",
                  }}
                >
                  <strong>{entry.quoteLabel}:</strong> "{entry.quoteText}"
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
