import { useId, useState } from "react";
import type { DialogRequest } from "../ConfirmDialog";
import type { DemoState } from "../../engine/reducer";
import { DEMO_INCIDENT_CODE } from "../../engine/scenario";

const NOTE_CHOICES = [
  "Site cleared, casualties handed over",
  "Handled by responders on site",
  "Situation under control",
] as const;

export function ResolveStep({
  state,
  onAskDialog,
  onReset,
}: {
  state: DemoState;
  onAskDialog: (dialog: DialogRequest) => void;
  onReset: () => void;
}) {
  const [note, setNote] = useState(state.resolutionNote);
  const grainId = useId();

  const dispatched = state.status === "DISPATCHED";
  const resolved = state.status === "RESOLVED";
  const count = state.assignedUnitIds.length;

  return (
    <div className="enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {dispatched && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 22, fontWeight: 600 }}>
            Closing this frees {count} {count === 1 ? "unit" : "units"}:{" "}
            {state.assignedUnitIds.join(", ")}
          </div>
          <h3 style={{ margin: 0, fontSize: 15 }}>Resolution note</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {NOTE_CHOICES.map((choice) => {
              const active = note === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => setNote(choice)}
                  aria-pressed={active}
                  style={{
                    minHeight: 44,
                    padding: "0 16px",
                    borderRadius: 999,
                    border: `1.5px solid ${active ? "#0F1A33" : "#8590AD"}`,
                    background: active ? "#0F1A33" : "#FFFFFF",
                    color: active ? "#FFFFFF" : "#0F1A33",
                    fontSize: 14,
                  }}
                >
                  {choice}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              onAskDialog({
                kind: "resolve",
                value: note,
                title: `Resolve ${DEMO_INCIDENT_CODE}?`,
                body: `All ${count} assigned units are released. This cannot be undone.`,
                confirmLabel: "Confirm resolve",
              })
            }
            style={{
              alignSelf: "flex-start",
              minHeight: 54,
              padding: "0 24px",
              borderRadius: 10,
              border: 0,
              background: "#0F1A33",
              color: "#FFFFFF",
              fontSize: 16,
              fontWeight: 600,
            }}
          >
            Resolve incident
          </button>
        </div>
      )}

      {resolved && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 18,
            alignItems: "center",
            textAlign: "center",
            padding: "12px 0",
          }}
        >
          <svg
            className="seal"
            width="190"
            height="190"
            viewBox="0 0 220 220"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <filter id={grainId} x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.85"
                  numOctaves={2}
                  seed={5}
                  result="n"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="n"
                  scale={13}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>
            <g filter={`url(#${grainId})`} stroke="#4A5AD9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="110" cy="110" r="72" strokeWidth="18" />
              <path d="M78 112l23 24 45-50" strokeWidth="18" />
              <circle cx="110" cy="110" r="100" strokeWidth="3" strokeDasharray="2 10" />
            </g>
          </svg>
          <div style={{ fontSize: 26, fontWeight: 600 }}>
            Incident resolved. Its units are free again.
          </div>
          <p style={{ margin: 0, maxWidth: 440, lineHeight: 1.6, color: "#46526B" }}>
            Note: {state.resolutionNote}. The citizen now sees “Resolved”, and the timeline below
            records who did what.
          </p>
          <button
            type="button"
            onClick={onReset}
            style={{
              minHeight: 48,
              padding: "0 22px",
              borderRadius: 10,
              border: 0,
              background: "#2F49D1",
              color: "#FFFFFF",
              fontSize: 15,
              fontWeight: 500,
            }}
          >
            Run it again, differently
          </button>
        </div>
      )}
    </div>
  );
}
