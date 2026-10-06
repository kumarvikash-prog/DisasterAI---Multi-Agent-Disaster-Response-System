import {
  RESOURCE_TYPE_ICONS,
  RESOURCE_TYPE_LABELS,
  type ResourceSummaryResponse,
} from "../types";
import styles from "../resources.module.css";

interface ResourceSummaryCardsProps {
  summary: ResourceSummaryResponse | undefined;
  isLoading: boolean;
}

export function ResourceSummaryCards({ summary, isLoading }: ResourceSummaryCardsProps) {
  if (isLoading || !summary) {
    return (
      <div className={styles.metricsGrid}>
        {[1, 2, 3].map((i) => (
          <div key={i} className={styles.metricCard}>
            <div className={styles.metricHeader}>Loading Metric...</div>
            <div className={styles.metricValue}>--</div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={styles.typeCardsSection}>
      {/* Overall fleet totals */}
      <div className={styles.metricsGrid}>
        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span>Total Units</span>
            <span className={styles.metricIcon}>🛡️</span>
          </div>
          <div className={styles.metricValue}>{summary.total_units}</div>
          <div className={styles.metricBreakdown}>
            <span>Active emergency fleet</span>
          </div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span>Available Units</span>
            <span className={styles.metricIcon}>🟢</span>
          </div>
          <div className={styles.metricValue} style={{ color: "#34d399" }}>
            {summary.total_available}
          </div>
          <div className={styles.metricBreakdown}>
            <span className={styles.availableText}>Ready for dispatch</span>
          </div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span>Assigned Units</span>
            <span className={styles.metricIcon}>🟠</span>
          </div>
          <div className={styles.metricValue} style={{ color: "#f59e0b" }}>
            {summary.total_assigned}
          </div>
          <div className={styles.metricBreakdown}>
            <span className={styles.assignedText}>Currently on mission</span>
          </div>
        </div>
      </div>

      {/* Breakdown per Resource Type */}
      <h2 className={styles.sectionHeading}>Fleet Readiness by Type</h2>
      <div className={styles.typeGrid}>
        {summary.types.map((t) => {
          const label = RESOURCE_TYPE_LABELS[t.type] ?? t.type;
          const icon = RESOURCE_TYPE_ICONS[t.type] ?? "🚑";
          return (
            <div key={t.type} className={styles.typeCard}>
              <div className={styles.typeCardTop}>
                <span className={styles.typeName}>
                  <span>{icon}</span> {label}
                </span>
                <span className={styles.typeCountBadge}>{t.total} total</span>
              </div>
              <div className={styles.typeStatsRow}>
                <span className={styles.availableText}>Available: {t.available}</span>
                <span className={styles.assignedText}>Assigned: {t.assigned}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
