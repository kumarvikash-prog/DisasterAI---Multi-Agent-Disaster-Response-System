import { useId, useState } from "react";
import { FAQ_ITEMS } from "../content";

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number>(0);
  const baseId = useId();

  return (
    <section
      style={{
        background: "#FFFFFF",
        borderTop: "1px solid #DCE2EE",
        width: "100%",
      }}
    >
      <div
        style={{
          maxWidth: 1100,
          margin: "0 auto",
          padding: "80px 24px",
          display: "flex",
          flexWrap: "wrap",
          gap: 40,
          alignItems: "flex-start",
        }}
      >
        <h2
          style={{
            margin: 0,
            flex: "1 1 280px",
            fontSize: 32,
            fontWeight: 600,
            letterSpacing: "-0.01em",
          }}
        >
          Frequently asked questions
        </h2>

        <div
          style={{
            flex: "2 1 520px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `${baseId}-faq-${idx}`;
            return (
              <div
                key={item.q}
                style={{ border: "1px solid #DCE2EE", borderRadius: 12 }}
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex((prev) => (prev === idx ? -1 : idx))}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  style={{
                    width: "100%",
                    minHeight: 60,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 16,
                    textAlign: "left",
                    padding: "14px 20px",
                    border: 0,
                    background: "transparent",
                    color: "#0F1A33",
                    fontSize: 16,
                    fontWeight: 600,
                  }}
                >
                  <span>{item.q}</span>
                  <span aria-hidden="true" style={{ fontSize: 22, fontWeight: 400 }}>
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen && (
                  <p
                    id={panelId}
                    style={{ margin: 0, padding: "0 20px 18px", lineHeight: 1.65, color: "#46526B" }}
                  >
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
