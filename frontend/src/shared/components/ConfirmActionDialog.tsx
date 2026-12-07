import { useEffect, useId, useRef } from "react";

export function ConfirmActionDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = "Cancel",
  variant = "dark",
  onConfirm,
  onCancel,
  isBusy = false,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "dark" | "light";
  onConfirm: () => void;
  onCancel: () => void;
  isBusy?: boolean;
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

  const dark = variant === "dark";

  return (
    <div
      className={dark ? "dialog" : undefined}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={handleKeyDown}
      style={{
        background: dark ? "#0F1A33" : "#FFFFFF",
        color: dark ? "#FFFFFF" : "#0F1A33",
        border: dark ? "none" : "1px solid #DCE2EE",
        borderRadius: 14,
        padding: 20,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        boxShadow: "0 24px 40px -20px rgba(15,26,51,0.45)",
      }}
    >
      <div>
        <div id={titleId} style={{ fontSize: 18, fontWeight: 600 }}>
          {title}
        </div>
        <div
          id={bodyId}
          style={{
            fontSize: 14,
            lineHeight: 1.6,
            color: dark ? "#C5CDE3" : "#46526B",
            marginTop: 6,
          }}
        >
          {body}
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button
          ref={confirmBtnRef}
          type="button"
          onClick={onConfirm}
          disabled={isBusy}
          style={{
            minHeight: 46,
            padding: "0 22px",
            borderRadius: 8,
            border: 0,
            background: dark ? "#FFFFFF" : "#0F1A33",
            color: dark ? "#0F1A33" : "#FFFFFF",
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isBusy}
          style={{
            minHeight: 46,
            padding: "0 18px",
            borderRadius: 8,
            border: `1.5px solid ${dark ? "#C5CDE3" : "#8590AD"}`,
            background: "transparent",
            color: dark ? "#FFFFFF" : "#0F1A33",
            fontSize: 15,
          }}
        >
          {cancelLabel}
        </button>
      </div>
    </div>
  );
}
