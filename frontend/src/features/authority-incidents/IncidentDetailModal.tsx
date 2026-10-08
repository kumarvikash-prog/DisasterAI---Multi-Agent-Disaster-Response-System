import type { AuthorityIncident } from "./types";
import {
  formatExactDateTime,
  formatIncidentTimestamp,
  formatResourceName,
  getHazardInfo,
} from "./utils";
import styles from "./incident-queue.module.css";

interface IncidentDetailModalProps {
  incident: AuthorityIncident | null;
  onClose: () => void;
  onRetry: (incident: AuthorityIncident) => Promise<void>;
  isRetrying: boolean;
}

export function IncidentDetailModal({
  incident,
  onClose,
  onRetry,
  isRetrying,
}: IncidentDetailModalProps) {
  if (!incident) return null;

  const hasResources =
    incident.required_resources &&
    Object.keys(incident.required_resources).length > 0;

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleBlock}>
            <span className={styles.incidentCode}>{incident.code}</span>
            <span className={`${styles.statusBadge} ${styles[`status_${incident.status}`] || ""}`}>
              {incident.status === "ANALYZING" && <span className={styles.pulseDot} />}
              {incident.status}
            </span>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.advisoryNotice}>
            <span className={styles.advisoryIcon}>🛡️</span>
            <div>
              <strong>Advisory Notice:</strong> All AI triage data, hazard classifications, and recommended units are advisory. Authority review is mandatory prior to dispatch.
            </div>
          </div>

          <div className={styles.gridDetails}>
            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>Urgency</span>
              <span className={`${styles.urgencyBadge} ${incident.urgency ? styles[`urgency_${incident.urgency.toUpperCase()}`] : ""}`}>
                {incident.urgency || "Unspecified"}
              </span>
            </div>

            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>Reported</span>
              <span
                className={styles.gridValue}
                title={formatExactDateTime(incident.created_at, true)}
              >
                {formatIncidentTimestamp(incident.created_at)}
              </span>
            </div>

            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>People Affected</span>
              <span className={styles.gridValue}>
                {incident.people_count !== null ? `${incident.people_count} reported` : "Unknown / Unspecified"}
              </span>
            </div>

            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>Analysis Status</span>
              <span className={styles.gridValue}>
                {incident.needs_manual_review
                  ? `Manual review required (${incident.analysis_attempts} attempts)`
                  : incident.status === "ANALYZING"
                  ? "AI engine processing..."
                  : "Completed"}
              </span>
            </div>
          </div>

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Location</div>
            <div className={styles.locationBox}>
              📍 {incident.location_text || "No landmark text provided"}
            </div>
          </div>

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Hazards Identified</div>
            <div className={styles.chipsRow}>
              {incident.hazard_types && incident.hazard_types.length > 0 ? (
                incident.hazard_types.map((h) => {
                  const info = getHazardInfo(h);
                  return (
                    <span key={h} className={styles.hazardChip}>
                      <span>{info.icon}</span>
                      <span>{info.label}</span>
                    </span>
                  );
                })
              ) : (
                <span className={styles.emptyNote}>No hazards detected or awaiting analysis.</span>
              )}
            </div>
          </div>

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Emergency Description</div>
            <div className={styles.summaryBox}>
              {incident.description || incident.summary || "No description provided."}
            </div>
          </div>

          {incident.summary && incident.description && incident.summary !== incident.description && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>AI Situation Summary</div>
              <div className={styles.summaryBox}>
                {incident.summary}
              </div>
            </div>
          )}

          {incident.risk_flags && incident.risk_flags.length > 0 && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>Risk Flags</div>
              <div className={styles.chipsRow}>
                {incident.risk_flags.map((flag) => (
                  <span key={flag} className={styles.riskChip}>
                    ⚠️ {flag.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Recommended Units</div>
            {hasResources ? (
              <div className={styles.resourceGrid}>
                {Object.entries(incident.required_resources).map(([resKey, count]) => (
                  <div key={resKey} className={styles.resourceItem}>
                    <span className={styles.resourceName}>{formatResourceName(resKey)}</span>
                    <span className={styles.resourceCount}>{count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className={styles.emptyNote}>No units recommended yet.</span>
            )}
          </div>
        </div>

        <div className={styles.modalFooter}>
          {incident.needs_manual_review && (
            <button
              type="button"
              className={styles.retryBtn}
              onClick={() => void onRetry(incident)}
              disabled={isRetrying}
            >
              {isRetrying ? "Scheduling..." : "🔄 Retry AI Analysis"}
            </button>
          )}
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
