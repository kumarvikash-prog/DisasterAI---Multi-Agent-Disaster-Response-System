/**
 * Authority Incidents page — placeholder for M1.3.
 * Full incident management, AI triage, and live dispatch are added in M1.3 - M1.5.
 */

import styles from "./home.module.css";

export function AuthorityHomePage() {
  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
      <div className={styles.hero}>
        <h1 className={styles.heroTitle}>Incident Operations</h1>
        <p className={styles.heroSub}>
          Live multi-agent triage, priority dispatch queue, and automated recommendations.
        </p>
        <div className={styles.comingSoon}>
          <span className={styles.badge}>Milestone M1.3</span>
          <p>Real-time citizen incident reporting and triage will be available in M1.3.</p>
        </div>
      </div>
    </div>
  );
}

