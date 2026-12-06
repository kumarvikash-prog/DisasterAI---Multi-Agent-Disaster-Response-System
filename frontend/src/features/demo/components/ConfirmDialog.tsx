import { useEffect, useId, useRef } from "react";

export interface DialogRequest {
  kind: "approve" | "reject" | "release" | "swap" | "add" | "resolve";
  title: string;
  body: string;
  confirmLabel: string;
  value?: string;
  otherId?: string;
}

export function ConfirmDialog({
  dialog,
  onConfirm,
  onCancel,
}: {
  dialog: DialogRequest;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const bodyId = useId();
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    confirmBtnRef.current?.focus();

    return () => {
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel();
    }
  };

  return (
    <div
      className="dialog"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={handleKeyDown}
      style={{
        background: "#0F1A33",
        color: "#FFFFFF",
        borderRadius: 14,
        padding: 20,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        boxShadow: "0 24px 40px -20px rgba(15,26,51,0.6)",
      }}
    >
      <div>
        <div id={titleId} style={{ fontSize: 18, fontWeight: 600 }}>
          {dialog.title}
        </div>
        <div
          id={bodyId}
          style={{ fontSize: 14, lineHeight: 1.6, color: "#C5CDE3", marginTop: 6 }}
        >
          {dialog.body}
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button
          ref={confirmBtnRef}
          type="button"
          onClick={onConfirm}
          style={{
            minHeight: 46,
            padding: "0 22px",
            borderRadius: 8,
            border: 0,
            background: "#FFFFFF",
            color: "#0F1A33",
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          {dialog.confirmLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            minHeight: 46,
            padding: "0 18px",
            borderRadius: 8,
            border: "1.5px solid #C5CDE3",
            background: "transparent",
            color: "#FFFFFF",
            fontSize: 15,
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
