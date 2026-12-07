import { useEffect, useRef, useState } from "react";
import { formatLabel, type DemoQueueIncident } from "../engine/reducer";

export function IncidentQueue({ incidents }: { incidents: DemoQueueIncident[] }) {
  const [entered, setEntered] = useState(false);
  const [changedKey, setChangedKey] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);
  const prevSignatureRef = useRef<string | null>(null);

  const signature = incidents
    .map((q) => `${q.code}:${q.status}:${q.scored ? q.score : "-"}:${q.level}`)
    .join("|");

  useEffect(() => {
    if (prevSignatureRef.current !== null && prevSignatureRef.current !== signature) {
      setChangedKey((prev) => prev + 1);
    }
    prevSignatureRef.current = signature;
  }, [signature]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      className={`queue${entered ? " queue-entered" : ""}`}
      style={{
        flex: "1 1 560px",
        minWidth: 0,
        background: "#FFFFFF",
        border: "1px solid #DCE2EE",
        borderRadius: 20,
        padding: 24,
      }}
    >
      <h2 style={{ margin: "0 0 12px", fontSize: 20 }}>Incident queue</h2>
      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            minWidth: 520,
            borderCollapse: "collapse",
            fontSize: 14,
            textAlign: "left",
          }}
        >
          <thead>
            <tr style={{ color: "#46526B", fontSize: 12 }}>
              <th scope="col" style={{ padding: "8px 10px 8px 0", fontWeight: 500 }}>
                Incident
              </th>
              <th scope="col" style={{ padding: "8px 10px", fontWeight: 500 }}>
                Hazard
              </th>
              <th scope="col" style={{ padding: "8px 10px", fontWeight: 500 }}>
                Priority
              </th>
              <th scope="col" style={{ padding: "8px 0 8px 10px", fontWeight: 500 }}>
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((q, idx) => (
              <tr
                key={idx === 0 ? `${q.code}-${changedKey}` : q.code}
                className={`demo-queue-row${idx === 0 && changedKey > 0 ? " demo-queue-changed" : ""}`}
                style={{
                  borderTop: "1px solid #E6EAF3",
                  background: idx === 0 ? "#EEF1FF" : "#FFFFFF",
                }}
              >
                <td className="landing-mono" style={{ padding: "14px 10px 14px 8px" }}>
                  {q.code}
                </td>
                <td style={{ padding: "14px 10px" }}>{q.hazard}</td>
                <td style={{ padding: "14px 10px", fontWeight: 600 }}>
                  {q.scored ? `${q.score} · ${formatLabel(q.level)}` : "—"}
                </td>
                <td style={{ padding: "14px 8px 14px 10px" }}>{formatLabel(q.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
