import { useEffect, useState } from "react";

export function NetworkStatusBanner() {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" && !navigator.onLine
  );
  const [isWaking, setIsWaking] = useState(false);
  const [wakingMsg, setWakingMsg] = useState("");
  const [isDismissedOffline, setIsDismissedOffline] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setIsDismissedOffline(false);
    };
    const handleOffline = () => {
      setIsOffline(true);
      setIsDismissedOffline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const handleServerState = (event: Event) => {
      const customEvent = event as CustomEvent<{ waking: boolean; message?: string }>;
      if (customEvent.detail) {
        setIsWaking(customEvent.detail.waking);
        setWakingMsg(
          customEvent.detail.message || "Waking server… this may take up to 60 seconds on cold start."
        );
      }
    };

    window.addEventListener("server:connection-state", handleServerState);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("server:connection-state", handleServerState);
    };
  }, []);

  if (!isOffline && !isWaking) {
    return null;
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex flex-col pointer-events-none" role="status" aria-live="polite">
      {isOffline && !isDismissedOffline && (
        <div className="pointer-events-auto flex items-center justify-center gap-3 px-4 py-2 text-sm font-medium shadow-md bg-red-800 text-red-100 border-b border-red-600 transition-all">
          <span className="text-base shrink-0" aria-hidden="true">
            📡
          </span>
          <span className="grow text-center">
            You are currently offline. Network requests may fail until your connection is restored.
          </span>
          <button
            type="button"
            className="bg-transparent text-inherit text-base cursor-pointer p-1 opacity-80 hover:opacity-100 hover:bg-white/10 rounded transition-all"
            onClick={() => setIsDismissedOffline(true)}
            aria-label="Dismiss offline banner"
          >
            ✕
          </button>
        </div>
      )}

      {isWaking && !isOffline && (
        <div className="pointer-events-auto flex items-center justify-center gap-3 px-4 py-2 text-sm font-medium shadow-md bg-blue-900 text-blue-100 border-b border-blue-600 transition-all">
          <span className="text-base shrink-0" aria-hidden="true">
            ⏳
          </span>
          <span className="grow text-center">
            {wakingMsg || "Waking the server… this may take up to 60 seconds on cold start."}
          </span>
        </div>
      )}
    </div>
  );
}

