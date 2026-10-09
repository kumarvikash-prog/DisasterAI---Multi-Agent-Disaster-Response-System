/**
 * Citizen emergency report list component.
 *
 * Displays all reports submitted by the citizen with:
 * - Incident code (INC-XXXXXX)
 * - Citizen-friendly status badge ("Under Review", "Dispatched", etc.)
 * - Relative submission time ("2 minutes ago")
 * - Summary snippet
 */

import type { ReportResponse } from "../types";
import { formatReportTimestamp, formatExactDateTime } from "../utils/formatTime";
import styles from "../citizen-reports.module.css";

interface ReportListProps {
  reports: ReportResponse[];
  isLoading: boolean;
  isError?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  onSelectReport: (reportId: string) => void;
  onOpenReportForm: () => void;
}

export function ReportList({
  reports,
  isLoading,
  isError = false,
  error = null,
  onRetry,
  onSelectReport,
  onOpenReportForm,
}: ReportListProps) {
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

  return (
    <div className={styles.container}>
      <div className={styles.actionBar}>
        <div className={styles.titleArea}>
          <h2 className={styles.heading}>Your Emergency Reports</h2>
          <p className={styles.subheading}>
            Track real-time response updates for incidents you have reported.
          </p>
        </div>
        <button
          id="report-emergency-btn"
          className={styles.reportEmergencyBtn}
          onClick={onOpenReportForm}
        >
          🚨 Report an emergency
        </button>
      </div>

      {isLoading ? (
        <div className={styles.loadingContainer}>
          <div className={styles.loadingSpinner} />
          <p className={styles.loadingText}>Loading your emergency reports…</p>
        </div>
      ) : isError ? (
        <div className={styles.errorStateCard} role="alert">
          <span style={{ fontSize: "1.75rem" }} aria-hidden="true">
            ⚠️
          </span>
          <h3 className={styles.errorStateTitle}>Unable to load reports</h3>
          <p className={styles.errorStateDesc}>
            {error?.message ||
              "We encountered an issue fetching your emergency reports. Please check your connection and try again."}
          </p>
          {onRetry && (
            <button type="button" className={styles.retryBtn} onClick={onRetry}>
              Try Again
            </button>
          )}
        </div>
      ) : reports.length === 0 ? (
        <div className={styles.emptyState}>
          <span style={{ fontSize: "2rem" }} aria-hidden="true">
            📋
          </span>
          <p className={styles.emptyTitle}>No Emergency Reports</p>
          <p className={styles.emptyText}>
            You haven't reported any emergencies yet. In case of an urgent incident or disaster, click below to submit a report.
          </p>
          <button
            className={styles.reportEmergencyBtn}
            onClick={onOpenReportForm}
          >
            🚨 Report an emergency
          </button>
        </div>
      ) : (
        <div className={styles.reportsList}>
          {reports.map((report) => (
            <div
              key={report.id}
              className={styles.reportCard}
              onClick={() => onSelectReport(report.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  onSelectReport(report.id);
                }
              }}
            >
              <div className={styles.cardHeader}>
                <div className={styles.codeBadgeGroup}>
                  <span className={styles.incidentCode}>
                    {report.incident_code}
                  </span>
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
                  {formatReportTimestamp(report.created_at)}
                </span>
              </div>

              <div className={styles.cardBody}>
                {report.description.length > 150
                  ? `${report.description.slice(0, 150)}...`
                  : report.description}
              </div>

              <div className={styles.cardFooter}>
                <span>
                  📍 {report.location_text ? report.location_text : `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`}
                </span>
                {report.people_count !== null && (
                  <span>👥 {report.people_count} {report.people_count === 1 ? "person" : "people"}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
