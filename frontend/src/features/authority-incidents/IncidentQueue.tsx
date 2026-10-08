import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiRequestError } from "../../shared/api/client";
import {
  approveIncident,
  getAuthorityIncidents,
  reanalyzeIncident,
  rejectIncident,
  resolveIncident,
  updateIncidentTriage,
} from "./api";
import { IncidentDetailModal } from "./IncidentDetailModal";
import type { AuthorityIncident, TriageUpdatePayload } from "./types";
import {
  formatExactDateTime,
  formatIncidentTimestamp,
  getHazardInfo,
} from "./utils";
import styles from "./incident-queue.module.css";

type FilterTab = "ALL" | "ANALYZING" | "PENDING_REVIEW" | "SUBMITTED" | "MANUAL_REVIEW";

export function IncidentQueue() {
  const [incidents, setIncidents] = useState<AuthorityIncident[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [hazardFilter, setHazardFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIncident, setSelectedIncident] = useState<AuthorityIncident | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState("");
  const [lifecycleSubmitting, setLifecycleSubmitting] = useState(false);
  const [lifecycleError, setLifecycleError] = useState("");

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoading(true);
    try {
      const data = await getAuthorityIncidents({
        status: filter === "ALL" || filter === "MANUAL_REVIEW" ? undefined : filter,
        priority: priorityFilter || undefined,
        hazard: hazardFilter || undefined,
      });
      setIncidents(data);
      setError("");
      return data;
    } catch {
      setError("Unable to load incidents.");
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [filter, priorityFilter, hazardFilter]);

  const refreshSelectedIncident = useCallback(async () => {
    const refreshed = await load(false);
    if (refreshed && selectedIncident) {
      setSelectedIncident(refreshed.find((item) => item.id === selectedIncident.id) ?? null);
    }
    setLifecycleError("");
  }, [load, selectedIncident]);

  const lifecycleMessage = (err: unknown) => {
    if (!(err instanceof ApiRequestError)) return "Unable to complete this incident action. Check your connection and try again.";
    switch (err.error.code) {
      case "INVALID_STATE_TRANSITION":
        return "This incident is no longer in a state that permits this action. Refresh before trying again.";
      case "UNITS_UNAVAILABLE":
        return "One or more selected units are no longer available. Refresh the incident and review the recommendation.";
      case "STALE_RECOMMENDATION":
        return "This recommendation is no longer current. Refresh the incident and review the latest plan.";
      case "STALE_VERSION":
        return "Another authority session changed this incident. Refresh before trying again.";
      case "EMPTY_PLAN":
        return "The current recommendation has no dispatchable plan. Update triage and review it before approving.";
      default:
        return err.error.message || "Unable to complete this incident action.";
    }
  };

  const handleApprove = async (incident: AuthorityIncident): Promise<boolean> => {
    if (incident.version === undefined || !incident.activeRecommendation) {
      setLifecycleError("The incident has no current recommendation to approve. Refresh and try again.");
      return false;
    }
    setLifecycleSubmitting(true);
    try {
      const updated = await approveIncident(incident.id, {
        expected_version: incident.version,
        recommendation_id: incident.activeRecommendation.id,
      });
      setSelectedIncident(updated);
      await load(false);
      setLifecycleError("");
      return true;
    } catch (err) {
      setLifecycleError(lifecycleMessage(err));
      return false;
    } finally {
      setLifecycleSubmitting(false);
    }
  };

  const handleReject = async (incident: AuthorityIncident, reason: string): Promise<boolean> => {
    setLifecycleSubmitting(true);
    try {
      const updated = await rejectIncident(incident.id, reason ? { reason } : {});
      setSelectedIncident(updated);
      await load(false);
      setLifecycleError("");
      return true;
    } catch (err) {
      setLifecycleError(lifecycleMessage(err));
      return false;
    } finally {
      setLifecycleSubmitting(false);
    }
  };

  const handleResolve = async (incident: AuthorityIncident, note: string): Promise<boolean> => {
    setLifecycleSubmitting(true);
    try {
      const updated = await resolveIncident(incident.id, note ? { note } : {});
      setSelectedIncident(updated);
      await load(false);
      setLifecycleError("");
      return true;
    } catch (err) {
      setLifecycleError(lifecycleMessage(err));
      return false;
    } finally {
      setLifecycleSubmitting(false);
    }
  };

  const hasAnalyzing = incidents.some((incident) => incident.status === "ANALYZING");

  useEffect(() => {
    void load(true);
  }, [load]);

  // Live polling when incidents are in AI processing state
  useEffect(() => {
    if (!hasAnalyzing) return;
    const timer = window.setInterval(() => void load(false), 3000);
    return () => window.clearInterval(timer);
  }, [hasAnalyzing, load]);

  const handleRetry = async (incident: AuthorityIncident) => {
    setRetryingId(incident.id);
    try {
      await reanalyzeIncident(incident.id);
      await load(false);
      if (selectedIncident?.id === incident.id) {
        setSelectedIncident((prev) =>
          prev ? { ...prev, status: "ANALYZING", needs_manual_review: false } : null
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.error.message
          : "Unable to schedule analysis."
      );
    } finally {
      setRetryingId(null);
    }
  };

  const handleSaveTriage = async (
    incident: AuthorityIncident,
    payload: Omit<TriageUpdatePayload, "expected_version">,
  ) => {
    if (incident.version === undefined) return;
    setSavingId(incident.id);
    try {
      const updated = await updateIncidentTriage(incident.id, {
        expected_version: incident.version,
        ...payload,
      });
      setSelectedIncident(updated);
      await load(false);
      setError("");
      setValidationError("");
    } catch (err) {
      if (err instanceof ApiRequestError && err.error.code === "STALE_VERSION") {
        setError("Another authority session changed this incident. The queue has been refreshed.");
        await load(false);
      } else if (err instanceof ApiRequestError && err.error.code === "INVALID_STATE_TRANSITION") {
        setError("This incident is no longer available for triage editing.");
        await load(false);
      } else {
        if (err instanceof ApiRequestError && err.status === 422) {
          const fields = err.error.details.fields;
          setValidationError(
            typeof fields === "object" && fields !== null
              ? Object.values(fields).filter((value): value is string => typeof value === "string").join(" ")
              : err.error.message,
          );
        }
        setError(err instanceof ApiRequestError ? err.error.message : "Unable to save triage changes.");
      }
    } finally {
      setSavingId(null);
    }
  };

  // Metrics computation
  const metrics = useMemo(() => {
    const total = incidents.length;
    const analyzing = incidents.filter((i) => i.status === "ANALYZING").length;
    const pendingReview = incidents.filter((i) => i.status === "PENDING_REVIEW").length;
    const manualReview = incidents.filter((i) => i.needs_manual_review).length;
    const submitted = incidents.filter((i) => i.status === "SUBMITTED").length;
    return { total, analyzing, pendingReview, manualReview, submitted };
  }, [incidents]);

  // Filtered and searched incidents list
  const filteredIncidents = useMemo(() => {
    return incidents.filter((item) => {
      // Tab filter
      if (filter === "ANALYZING" && item.status !== "ANALYZING") return false;
      if (filter === "PENDING_REVIEW" && item.status !== "PENDING_REVIEW") return false;
      if (filter === "SUBMITTED" && item.status !== "SUBMITTED") return false;
      if (filter === "MANUAL_REVIEW" && !item.needs_manual_review) return false;

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesCode = item.code.toLowerCase().includes(query);
        const matchesSummary = (item.description || item.summary || "").toLowerCase().includes(query);
        const matchesLocation = (item.location_text || "").toLowerCase().includes(query);
        const matchesHazard = item.hazard_types.some((h) =>
          h.toLowerCase().includes(query)
        );
        return matchesCode || matchesSummary || matchesLocation || matchesHazard;
      }
      return true;
    });
  }, [incidents, filter, searchQuery]);

  return (
    <section className={styles.container}>
      {/* Header Area */}
      <div className={styles.headerArea}>
        <div className={styles.titleArea}>
          <div className={styles.titleRow}>
            <h1 className={styles.pageTitle}>Incident Operations</h1>
            <span className={styles.triageBadge}>LIVE TRIAGE</span>
          </div>
          <p className={styles.pageSubtitle}>
            AI analysis is advisory and always requires authority review.
          </p>
        </div>

        <div className={styles.headerActions}>
          <div className={styles.liveIndicator}>
            <span className={styles.livePulseDot} />
            <span>
              {hasAnalyzing ? "AI Processing Active (Syncing 3s)" : "Live Feed Active"}
            </span>
          </div>
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={() => void load(true)}
            disabled={isLoading}
            aria-label="Refresh incident queue"
          >
            <span>🔄</span>
            <span>{isLoading ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* AI Advisory Notice */}
      <div className={styles.advisoryBanner}>
        <div className={styles.advisoryIcon}>🛡️</div>
        <div className={styles.advisoryContent}>
          <div className={styles.advisoryTitle}>AI Analysis Advisory Notice</div>
          <p className={styles.advisoryText}>
            AI analysis is advisory and always requires authority review. All hazard
            classifications, urgency levels, and recommended units must be verified by
            a human authority before dispatch.
          </p>
        </div>
      </div>

      {/* Error Alert Bar */}
      {error && (
        <div className={styles.alertBar} role="alert">
          <span>⚠️ {error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            style={{ background: "none", border: "none", color: "inherit", cursor: "pointer" }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Metrics Bar */}
      <div className={styles.metricsGrid}>
        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span>Total Incidents</span>
            <span className={styles.metricIcon}>📋</span>
          </div>
          <div className={styles.metricValue}>{metrics.total}</div>
          <div className={styles.metricSubtext}>Reported emergencies</div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span>In AI Triage</span>
            <span className={styles.metricIcon}>⏳</span>
          </div>
          <div className={styles.metricValue} style={{ color: "#818cf8" }}>
            {metrics.analyzing}
          </div>
          <div className={styles.metricSubtext}>Active model extraction</div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span>Pending Review</span>
            <span className={styles.metricIcon}>⚡</span>
          </div>
          <div className={styles.metricValue} style={{ color: "#fbbf24" }}>
            {metrics.pendingReview}
          </div>
          <div className={styles.metricSubtext}>Awaiting dispatch review</div>
        </div>

        <div className={styles.metricCard}>
          <div className={styles.metricHeader}>
            <span>Manual Review</span>
            <span className={styles.metricIcon}>⚠️</span>
          </div>
          <div
            className={styles.metricValue}
            style={{ color: metrics.manualReview > 0 ? "#f87171" : "#94a3b8" }}
          >
            {metrics.manualReview}
          </div>
          <div className={styles.metricSubtext}>Fallback intervention needed</div>
        </div>
      </div>

      {/* Controls Bar: Filter Tabs & Search */}
      <div className={styles.controlsBar}>
        <div className={styles.filterTabs} role="tablist">
          <button
            type="button"
            className={`${styles.tabBtn} ${filter === "ALL" ? styles.tabBtnActive : ""}`}
            onClick={() => setFilter("ALL")}
          >
            <span>All Incidents</span>
            <span className={styles.tabCount}>{metrics.total}</span>
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${filter === "ANALYZING" ? styles.tabBtnActive : ""}`}
            onClick={() => setFilter("ANALYZING")}
          >
            <span>Analyzing</span>
            <span className={styles.tabCount}>{metrics.analyzing}</span>
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${filter === "PENDING_REVIEW" ? styles.tabBtnActive : ""}`}
            onClick={() => setFilter("PENDING_REVIEW")}
          >
            <span>Pending Review</span>
            <span className={styles.tabCount}>{metrics.pendingReview}</span>
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${filter === "SUBMITTED" ? styles.tabBtnActive : ""}`}
            onClick={() => setFilter("SUBMITTED")}
          >
            <span>Submitted</span>
            <span className={styles.tabCount}>{metrics.submitted}</span>
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${filter === "MANUAL_REVIEW" ? styles.tabBtnActive : ""}`}
            onClick={() => setFilter("MANUAL_REVIEW")}
          >
            <span>Needs Manual Review</span>
            <span className={styles.tabCount}>{metrics.manualReview}</span>
          </button>
        </div>

        <div className={styles.searchBox}>
          <span className={styles.searchIcon}>🔍</span>
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search code, hazard, location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer" }}
            >
              ✕
            </button>
          )}
        </div>
        <div className={styles.searchBox}>
          <select
            aria-label="Filter by priority"
            className={styles.searchInput}
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value)}
          >
            <option value="">All priorities</option>
            {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((value) => <option key={value}>{value}</option>)}
          </select>
          <select
            aria-label="Filter by hazard"
            className={styles.searchInput}
            value={hazardFilter}
            onChange={(event) => setHazardFilter(event.target.value)}
          >
            <option value="">All hazards</option>
            {['BUILDING_COLLAPSE', 'EARTHQUAKE', 'FIRE', 'FLOOD', 'LANDSLIDE', 'ROAD_ACCIDENT', 'OTHER'].map((value) => <option key={value}>{value}</option>)}
          </select>
        </div>
      </div>

      {/* Table Card */}
      <div className={styles.tableCard}>
        <div className={styles.tableToolbar}>
          <span className={styles.tableTitle}>Incident Queue</span>
          <span className={styles.tableMeta}>
            Showing {filteredIncidents.length} of {incidents.length} incidents
          </span>
        </div>

        {incidents.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>🛡️</div>
            <div className={styles.emptyTitle}>No incidents reported yet.</div>
            <p className={styles.emptyText}>
              Emergency calls and citizen disaster reports will appear here in real time.
            </p>
          </div>
        ) : filteredIncidents.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>🔍</div>
            <div className={styles.emptyTitle}>No matching incidents found.</div>
            <p className={styles.emptyText}>
              Try adjusting your filter tabs or search query.
            </p>
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Incident</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>People</th>
                  <th>Analysis</th>
                  <th>Location</th>
                  <th>Emergency Description</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredIncidents.map((incident) => {
                  const isRetrying = retryingId === incident.id;
                  return (
                    <tr
                      key={incident.id}
                      className={styles.tableRow}
                      onClick={() => setSelectedIncident(incident)}
                    >
                      {/* Incident Code & Time */}
                      <td>
                        <div className={styles.incidentCell}>
                          <span className={styles.incidentCode}>{incident.code}</span>
                          <span
                            className={styles.timeText}
                            title={formatExactDateTime(incident.created_at, true)}
                          >
                            {formatIncidentTimestamp(incident.created_at)}
                          </span>
                        </div>
                      </td>

                      <td>
                        <span className={styles.urgencyBadge}>
                          {incident.effective_priority_level || "Pending"}
                          {incident.priority_score !== null && incident.priority_score !== undefined
                            ? ` · ${incident.priority_score}`
                            : ""}
                        </span>
                      </td>

                      <td>{incident.people_count === null ? "Unknown" : incident.people_count}</td>

                      {/* Status */}
                      <td>
                        <span
                          className={`${styles.statusBadge} ${
                            styles[`status_${incident.status}`] || ""
                          }`}
                        >
                          {incident.status === "ANALYZING" && (
                            <span className={styles.pulseDot} />
                          )}
                          {incident.status}
                        </span>
                      </td>

                      {/* Analysis Column */}
                      <td>
                        <div className={styles.analysisCell}>
                          {incident.status === "ANALYZING" ? (
                            <span className={styles.analyzingChip}>
                              <span className={styles.pulseDot} />
                              AI analysis in progress...
                            </span>
                          ) : incident.needs_manual_review ? (
                            <div className={styles.manualReviewChip}>
                              <span>⚠️</span>
                              <span>Analysis failed — enter details manually</span>
                            </div>
                          ) : incident.hazard_types && incident.hazard_types.length > 0 ? (
                            <>
                              <div className={styles.analysisRow}>
                                {incident.urgency && (
                                  <span
                                    className={`${styles.urgencyBadge} ${
                                      styles[`urgency_${incident.urgency.toUpperCase()}`] || ""
                                    }`}
                                  >
                                    {incident.urgency}
                                  </span>
                                )}
                                {incident.people_count !== null && (
                                  <span className={styles.peopleBadge}>
                                    👥 {incident.people_count}
                                  </span>
                                )}
                              </div>
                              <div className={styles.chipsRow}>
                                {incident.hazard_types.map((h) => {
                                  const info = getHazardInfo(h);
                                  return (
                                    <span key={h} className={styles.hazardChip}>
                                      <span>{info.icon}</span>
                                      <span>{info.label}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </>
                          ) : (
                            <span style={{ color: "#64748b", fontSize: "0.8125rem" }}>
                              {incident.status === "SUBMITTED"
                                ? "Queued for analysis..."
                                : "— · —"}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Location */}
                      <td>
                        <div className={styles.locationCell}>
                          <span>📍</span>
                          <span>{incident.location_text || "—"}</span>
                        </div>
                      </td>

                      {/* Emergency Description */}
                      <td>
                        <div
                          className={styles.summaryCell}
                          title={incident.description || incident.summary || ""}
                        >
                          {incident.description || incident.summary || "—"}
                        </div>
                      </td>

                      {/* Action */}
                      <td>
                        <div className={styles.actionCell}>
                          {incident.needs_manual_review && (
                            <button
                              type="button"
                              className={styles.retryBtn}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRetry(incident);
                              }}
                              disabled={isRetrying}
                              title="Re-run AI analysis pipeline"
                            >
                              <span>🔄</span>
                              <span>{isRetrying ? "Retrying..." : "Retry AI analysis"}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className={styles.viewBtn}
                            onClick={() => setSelectedIncident(incident)}
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Incident Detail Modal */}
      <IncidentDetailModal
        incident={selectedIncident}
        onClose={() => setSelectedIncident(null)}
        onRetry={handleRetry}
        isRetrying={retryingId === selectedIncident?.id}
        onSaveTriage={handleSaveTriage}
        isSaving={savingId === selectedIncident?.id}
        validationError={validationError}
        onApprove={handleApprove}
        onReject={handleReject}
        onResolve={handleResolve}
        isLifecycleSubmitting={lifecycleSubmitting}
        lifecycleError={lifecycleError}
        onRefresh={refreshSelectedIncident}
      />
    </section>
  );
}
