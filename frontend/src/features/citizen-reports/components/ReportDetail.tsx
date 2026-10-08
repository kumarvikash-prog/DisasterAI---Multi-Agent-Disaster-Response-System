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
        <div className={styles.emptyState}>
          <p className={styles.emptyText}>Loading report details...</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className={styles.container}>
        <div className={styles.bannerError}>
          {error?.message || "Report could not be found or you do not have permission to view it."}
        </div>
        <button className={styles.cancelBtn} onClick={onBack}>
          ← Back to your reports
        </button>
      </div>
    );
  }

  const isTerminal = report.status === "RESOLVED" || report.status === "REJECTED";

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
