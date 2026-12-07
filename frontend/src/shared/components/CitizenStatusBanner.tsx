export function CitizenStatusBanner({
  title,
  note,
  submessage,
  icon,
  statusKey,
  footnote,
  compact = false,
  tone = "neutral",
}: {
  title: string;
  note?: string | null;
  submessage?: string;
  icon?: string;
  statusKey?: string;
  footnote?: string;
  compact?: boolean;
  tone?: "neutral" | "amber" | "blue" | "emerald";
}) {
  const borderColors: Record<string, string> = {
    neutral: "#DCE2EE",
    amber: "#F1D4A5",
    blue: "#BDD0F6",
    emerald: "#A7DFC5",
  };
  const bgColors: Record<string, string> = {
    neutral: "#FFFFFF",
    amber: "#FFFBF2",
    blue: "#F5F8FE",
    emerald: "#F4FBF7",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        className={statusKey ? `cz-${statusKey}` : undefined}
        aria-live="polite"
        role="status"
        style={{
          background: bgColors[tone] ?? "#FFFFFF",
          border: `1px solid ${borderColors[tone] ?? "#DCE2EE"}`,
          borderRadius: 14,
          padding: compact ? "14px 16px" : "16px 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          {icon && (
            <span style={{ fontSize: 18, lineHeight: 1.3 }} aria-hidden="true">
              {icon}
            </span>
          )}
          <div>
            <div
              style={{
                fontSize: compact ? 15 : 20,
                fontWeight: 600,
                color: "#0F1A33",
                lineHeight: 1.35,
              }}
            >
              {title}
            </div>
            {note && (
              <div style={{ fontSize: compact ? 13 : 14, color: "#33405C", marginTop: 4, lineHeight: 1.55 }}>
                {note}
              </div>
            )}
            {submessage && (
              <div style={{ fontSize: 13, color: "#46526B", marginTop: 4, lineHeight: 1.5 }}>
                {submessage}
              </div>
            )}
          </div>
        </div>
      </div>
      {footnote && <div style={{ fontSize: 12, color: "#33405C" }}>{footnote}</div>}
    </div>
  );
}
