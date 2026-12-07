import { useEffect, useRef, useState } from "react";
import { AuditTimelineList } from "../../../shared/components/AuditTimelineList";
import type { LogEntry } from "../engine/reducer";

export function Timeline({ log }: { log: LogEntry[] }) {
  const [entered, setEntered] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const entries = log.slice(-9).reverse();
  const logClass = log.length < 2 ? "" : log.length % 2 === 1 ? "log-b" : "log-a";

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
      className={entered ? "timeline-entered" : undefined}
      style={{
        minWidth: 0,
        background: "#FFFFFF",
        border: "1px solid #DCE2EE",
        borderRadius: 20,
        padding: 24,
      }}
    >
      <AuditTimelineList
        title="Timeline for this incident"
        entries={entries}
        logKey={log.length}
        logClass={logClass}
        itemClassName="demo-log-item"
      />
    </section>
  );
}
