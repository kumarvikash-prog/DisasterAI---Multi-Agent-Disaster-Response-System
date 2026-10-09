/**
 * Citizen emergency report detail view component.
 *
 * Implements:
 * - 20-second status polling (via useReportDetail)
 * - Automatic polling pause when tab is hidden
 * - Polling stop on terminal states (RESOLVED, REJECTED)
 * - Strict plain-text rendering for description and user content (no dangerouslySetInnerHTML)
 */

import { useReportDetail } from "../hooks/useCitizenReports";
import { formatReportTimestamp, formatExactDateTime } from "../utils/formatTime";
import styles from "../citizen-reports.module.css";

interface ReportDetailProps {
  reportId: string;
  onBack: () => void;
}

function formatCitizenResource(type: string, count: number): string {
  switch (type.toUpperCase()) {
    case "AMBULANCE":
      return count === 1 ? "Ambulance" : "Ambulances";
    case "FIRE_TRUCK":
      return count === 1 ? "Fire Rescue Unit" : "Fire Rescue Units";
    case "RESCUE_TEAM":
      return count === 1 ? "Rescue Team" : "Rescue Teams";
    case "MEDICAL_TEAM":
      return count === 1 ? "Medical Team" : "Medical Teams";
    default:
      return type.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function getStatusGuidance(status: string): {
  icon: string;
  message: string;
  submessage?: string;
  className: string;
} {
  switch (status) {
    case "Under Review":
      return {
        icon: "⏳",
        message: "Your report is under review by emergency response authorities.",
        submessage:
          "Coordinators are assessing the situation to dispatch appropriate emergency teams. Please remain in a safe location.",
        className: styles.statusExplanationUnderReview,
      };
    case "Dispatched":
      return {
        icon: "🚒",
        message: "Emergency response units have been dispatched to your location.",
        submessage:
          "Units are en route or on-scene. Follow safety guidance from first responders upon arrival.",
        className: styles.statusExplanationDispatched,
      };
    case "Resolved":
      return {
        icon: "✅",
        message: "This incident has been marked as resolved.",
        submessage:
          "Response operations for this incident have concluded and the situation has stabilized.",
        className: styles.statusExplanationResolved,
      };
    case "Not Confirmed":
      return {
        icon: "ℹ️",
        message: "This report was reviewed and marked as not confirmed.",
        submessage:
          "Authorities reviewed the submission and determined no active emergency response was required.",
        className: styles.statusExplanationNotConfirmed,
      };
    default:
      return {
        icon: "ℹ️",
        message: "Your emergency report has been received and is being processed.",
        className: styles.statusExplanationUnderReview,
      };
  }
}

export function ReportDetail({ reportId, onBack }: ReportDetailProps) {
  const { data: report, isLoading, error } = useReportDetail(reportId);

  const getStatusClass = (status: string) => {
    switch (status) {
      case "Under Review":
        return styles.statusUnderReview;
      case "Dispatched":
        return styles.statusDispatched;
      case "Resolved":
        return styles.statusResolved;
      case "Not Confirmed":
        return styles.statusNotConfirmed;
      default:
        return styles.statusUnderReview;
    }
  };

  if (isLoading) {
    return (
      <div className={styles.container}>
        <div className={styles.loadingContainer}>
          <div className={styles.loadingSpinner} />
          <p className={styles.loadingText}>Loading report details…</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className={styles.container}>
        <div className={styles.bannerError} role="alert">
          {error?.message || "Report could not be found or you do not have permission to view it."}
        </div>
        <button className={styles.cancelBtn} onClick={onBack}>
          ← Back to your reports
        </button>
      </div>
    );
  }

  const isTerminal = report.status === "RESOLVED" || report.status === "REJECTED";
  const guidance = getStatusGuidance(report.citizen_status);

  return (
    <div className={styles.container}>
      <button className={styles.cancelBtn} onClick={onBack} style={{ alignSelf: "flex-start" }}>
        ← Back to all reports
      </button>

      <div className={styles.detailCard}>
        <div className={styles.detailHeader}>
          <div className={styles.detailTitle}>
            <span>{report.incident_code}</span>
            <span
              className={`${styles.statusBadge} ${getStatusClass(report.citizen_status)}`}
            >
              {report.citizen_status}
            </span>
          </div>
          <span
            className={styles.timeAgo}
            title={formatExactDateTime(report.created_at, true)}
          >
            Submitted {formatReportTimestamp(report.created_at)}
          </span>
        </div>

        {/* Friendly plain-English status guidance */}
        <div className={`${styles.statusExplanation} ${guidance.className}`} role="status">
          <span className={styles.statusIcon} aria-hidden="true">
            {guidance.icon}
          </span>
          <div>
            <strong>{guidance.message}</strong>
            {guidance.submessage && (
              <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.8125rem", opacity: 0.9 }}>
                {guidance.submessage}
              </p>
            )}
          </div>
        </div>

        {/* Emergency Description rendered strictly as plain text */}
        <div className={styles.formGroup}>
          <span className={styles.metaLabel}>Emergency Description</span>
          <div className={styles.detailDescription} id="report-detail-description">
            {report.description}
          </div>
        </div>

        {/* Metadata Grid */}
        <div className={styles.metaGrid}>
          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>People Affected</span>
            <span className={styles.metaValue} id="report-detail-people-count">
              {report.people_count !== null
                ? `${report.people_count} ${report.people_count === 1 ? "person" : "people"}`
                : "Not specified"}
            </span>
          </div>

          <div className={styles.metaItem}>
            <span className={styles.metaLabel}>Coordinates</span>
            <span className={styles.metaValue} id="report-detail-coordinates">
              {report.latitude.toFixed(6)}, {report.longitude.toFixed(6)}
            </span>
          </div>

          {report.location_text && (
            <div className={styles.metaItem} style={{ gridColumn: "1 / -1" }}>
              <span className={styles.metaLabel}>Landmark / Address</span>
              <span className={styles.metaValue} id="report-detail-location-text">
                {report.location_text}
              </span>
            </div>
          )}

          {report.reject_reason && (
            <div className={styles.metaItem} style={{ gridColumn: "1 / -1" }}>
              <span className={styles.metaLabel}>Authority update</span>
              <span className={styles.metaValue}>Not confirmed: {report.reject_reason}</span>
            </div>
          )}

          {report.resolution_note && (
            <div className={styles.metaItem} style={{ gridColumn: "1 / -1" }}>
              <span className={styles.metaLabel}>Authority update</span>
              <span className={styles.metaValue} id="report-detail-resolution-note">
                Resolved: {report.resolution_note}
              </span>
            </div>
          )}

          {report.response_resources && Object.keys(report.response_resources).length > 0 && (
            <div className={styles.metaItem} style={{ gridColumn: "1 / -1" }}>
              <span className={styles.metaLabel}>Response Resources</span>
              <ul className={styles.resourceList} id="report-detail-response-resources">
                {Object.entries(report.response_resources).map(([type, count]) => (
                  <li
                    key={type}
                    className={styles.resourceItem}
                    aria-label={`${count} ${formatCitizenResource(type, count)}`}
                  >
                    <span className={styles.resourceCountBadge}>{count}</span>
                    <span>{formatCitizenResource(type, count)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>


        {!isTerminal && (
          <div className={styles.pollingNotice}>
            <span className={styles.pollingDot} />
            <span>Checking live updates every 20 seconds</span>
          </div>
        )}
      </div>
    </div>
  );
}
