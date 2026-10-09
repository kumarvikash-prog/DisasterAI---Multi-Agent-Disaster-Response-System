import { useCallback, useEffect, useState } from "react";
import { resourcesApi } from "../resources/api";
import {
  RESOURCE_TYPE_ICONS,
  RESOURCE_TYPE_LABELS,
  type ResourceSummaryResponse,
} from "../resources/types";
import { getIncidentStats } from "./api";
import type { IncidentStats } from "./types";
import styles from "./dashboard.module.css";

export function AuthorityDashboard() {
  const [stats, setStats] = useState<IncidentStats | null>(null);
  const [resourceSummary, setResourceSummary] = useState<ResourceSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const [statsData, resSummary] = await Promise.all([
        getIncidentStats(),
        resourcesApi.summary(),
      ]);
      setStats(statsData);
      setResourceSummary(resSummary);
      setError("");
    } catch {
      setError("Unable to refresh dashboard metrics.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();

    // 8s polling to match Master Implementation Plan, pausing when tab is backgrounded
    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        void fetchData();
      }
    }, 8000);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        void fetchData();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchData]);

  const hasShortages =
    resourceSummary?.types.some((t) => (t.needed ?? 0) > t.available) ?? false;

  return (
    <div className={styles.dashboardContainer}>
      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.sectionTitle}>Authority Command Overview</h2>
          <p className={styles.sectionSubtitle}>
            Live operational metrics and response resource capacity.
          </p>
        </div>
      </div>

      {error && <div className={styles.errorState}>{error}</div>}

      {/* 4 Stat Counter Cards */}
      <div className={styles.statsGrid}>
        <div className={`${styles.statCard} ${styles.statCardActive}`}>
          <div className={styles.statHeader}>
            <span className={styles.statLabel}>Active Incidents</span>
            <span className={styles.statIcon}>⚡</span>
          </div>
          <div className={`${styles.statValue} ${styles.statValueActive}`}>
            {isLoading && !stats ? "—" : stats?.active ?? 0}
          </div>
          <div className={styles.statSubtext}>Pending review + Dispatched</div>
        </div>

        <div className={`${styles.statCard} ${styles.statCardCritical}`}>
          <div className={styles.statHeader}>
            <span className={styles.statLabel}>Critical Incidents</span>
            <span className={styles.statIcon}>🚨</span>
          </div>
          <div className={`${styles.statValue} ${styles.statValueCritical}`}>
            {isLoading && !stats ? "—" : stats?.critical ?? 0}
          </div>
          <div className={styles.statSubtext}>High-risk priority requiring triage</div>
        </div>

        <div className={`${styles.statCard} ${styles.statCardDispatched}`}>
          <div className={styles.statHeader}>
            <span className={styles.statLabel}>Dispatched</span>
            <span className={styles.statIcon}>🚒</span>
          </div>
          <div className={`${styles.statValue} ${styles.statValueDispatched}`}>
            {isLoading && !stats ? "—" : stats?.dispatched ?? 0}
          </div>
          <div className={styles.statSubtext}>Units en route or on-scene</div>
        </div>

        <div className={`${styles.statCard} ${styles.statCardResolved}`}>
          <div className={styles.statHeader}>
            <span className={styles.statLabel}>Resolved</span>
            <span className={styles.statIcon}>✅</span>
          </div>
          <div className={`${styles.statValue} ${styles.statValueResolved}`}>
            {isLoading && !stats ? "—" : stats?.resolved ?? 0}
          </div>
          <div className={styles.statSubtext}>Successfully stabilized</div>
        </div>
      </div>

      {/* Resource Fleet Overview */}
      <div className={styles.resourceCard}>
        <div className={styles.resourceCardHeader}>
          <div className={styles.resourceCardTitleArea}>
            <h3 className={styles.resourceCardTitle}>
              <span>Response Fleet Availability & Demand</span>
            </h3>
            <p className={styles.resourceCardDesc}>
              Required units calculated from active incidents pending authority dispatch.
            </p>
          </div>
          {hasShortages && (
            <div className={styles.shortageAlertBadge}>
              <span>⚠️</span>
              <span>Resource Shortage Detected</span>
            </div>
          )}
        </div>

        <div className={styles.tableContainer}>
          <table className={styles.resourceTable}>
            <thead>
              <tr>
                <th>Resource Type</th>
                <th>Total Fleet</th>
                <th>Available</th>
                <th>Assigned</th>
                <th>Needed (Pending)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {resourceSummary?.types.map((item) => {
                const needed = item.needed ?? 0;
                const isShortage = needed > item.available;
                const label = RESOURCE_TYPE_LABELS[item.type] || item.type;
                const icon = RESOURCE_TYPE_ICONS[item.type] || "📦";

                return (
                  <tr
                    key={item.type}
                    className={`${styles.resourceRow} ${isShortage ? styles.resourceRowShortage : ""}`}
                  >
                    <td>
                      <div className={styles.typeNameCell}>
                        <span className={styles.typeIcon}>{icon}</span>
                        <span>{label}</span>
                      </div>
                    </td>
                    <td>
                      <span className={styles.countBadge}>{item.total}</span>
                    </td>
                    <td>
                      <span className={`${styles.countBadge} ${styles.countAvailable}`}>
                        {item.available}
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.countBadge} ${styles.countAssigned}`}>
                        {item.assigned}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`${styles.countBadge} ${
                          isShortage ? styles.countNeededShortage : styles.countNeeded
                        }`}
                      >
                        {needed}
                      </span>
                    </td>
                    <td>
                      {isShortage ? (
                        <span className={`${styles.statusBadge} ${styles.badgeShortage}`}>
                          Shortage (-{needed - item.available})
                        </span>
                      ) : (
                        <span className={`${styles.statusBadge} ${styles.badgeAdequate}`}>
                          Adequate
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
