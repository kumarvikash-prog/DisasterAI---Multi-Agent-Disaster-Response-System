import { useEffect, useState } from "react";
import styles from "./network-banner.module.css";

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
    <div className={styles.bannerWrapper} role="status" aria-live="polite">
      {isOffline && !isDismissedOffline && (
        <div className={`${styles.banner} ${styles.offlineBanner}`}>
          <span className={styles.icon} aria-hidden="true">
            📡
          </span>
          <span className={styles.text}>
            You are currently offline. Network requests may fail until your connection is restored.
          </span>
          <button
            type="button"
            className={styles.dismissBtn}
            onClick={() => setIsDismissedOffline(true)}
            aria-label="Dismiss offline banner"
          >
            ✕
          </button>
        </div>
      )}

      {isWaking && !isOffline && (
        <div className={`${styles.banner} ${styles.wakingBanner}`}>
          <span className={styles.icon} aria-hidden="true">
            ⏳
          </span>
          <span className={styles.text}>
            {wakingMsg || "Waking the server… this may take up to 60 seconds on cold start."}
          </span>
        </div>
      )}
    </div>
  );
}
