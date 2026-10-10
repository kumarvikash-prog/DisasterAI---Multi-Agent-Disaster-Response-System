import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInRouterContext, useSearchParams } from "react-router-dom";
import { ApiRequestError } from "../../shared/api/client";
import {
  approveIncident,
  getAuthorityIncidentById,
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

type FilterTab = "ALL" | "ANALYZING" | "PENDING_REVIEW" | "SUBMITTED" | "MANUAL_REVIEW";

const PAGE_SIZE = 50;

function getStatusBadgeClasses(status: string): string {
  switch (status) {
    case "ANALYZING":
      return "bg-blue-50 border border-blue-200 text-blue-600 shadow-[0_0_10px_rgba(37,99,235,0.1)]";
    case "PENDING_REVIEW":
      return "bg-amber-50 border border-amber-200 text-amber-700";
    case "SUBMITTED":
      return "bg-slate-100 border border-slate-200 text-slate-600";
    case "DISPATCHED":
      return "bg-sky-50 border border-sky-200 text-sky-700";
    case "RESOLVED":
      return "bg-emerald-50 border border-emerald-200 text-emerald-700";
    case "REJECTED":
      return "bg-red-50 border border-red-200 text-red-600";
    default:
      return "bg-slate-100 border border-slate-200 text-slate-600";
  }
}

function getUrgencyBadgeClasses(urgency?: string | null): string {
  switch (urgency?.toUpperCase()) {
    case "CRITICAL":
      return "bg-red-50 text-red-600 border border-red-200";
    case "HIGH":
      return "bg-orange-50 text-orange-600 border border-orange-200";
    case "MEDIUM":
      return "bg-amber-50 text-amber-700 border border-amber-200";
    case "LOW":
      return "bg-emerald-50 text-emerald-700 border border-emerald-200";
    default:
      return "bg-slate-100 text-slate-600 border border-slate-200";
  }
}

interface IncidentQueueInternalProps {
  searchParams: URLSearchParams;
  setSearchParams: (updater: (prev: URLSearchParams) => URLSearchParams) => void;
}

function IncidentQueueInternal({ searchParams, setSearchParams }: IncidentQueueInternalProps) {
  // URL-persisted filters & pagination
  const tab = (searchParams.get("tab") as FilterTab) || "ALL";
  const priorityFilter = searchParams.get("priority") || "";
  const hazardFilter = searchParams.get("hazard") || "";
  const page = Math.max(0, parseInt(searchParams.get("page") || "0", 10) || 0);
  const incidentQueryParam = searchParams.get("incident") || searchParams.get("selected") || "";

  const [incidents, setIncidents] = useState<AuthorityIncident[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIncident, setSelectedIncident] = useState<AuthorityIncident | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState("");
  const [lifecycleSubmitting, setLifecycleSubmitting] = useState(false);
  const [lifecycleError, setLifecycleError] = useState("");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [newIncidentIds, setNewIncidentIds] = useState<Set<string>>(new Set());
  const prevIdsRef = useRef<Set<string>>(new Set());

  const handleSelectIncident = async (incident: AuthorityIncident) => {
    setSelectedIncident(incident);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("incident", incident.code);
      return next;
    });
    // Ensure full detail including recommendation, assigned resources, and timeline is loaded
    if (!incident.activeRecommendation && (!incident.timeline || incident.timeline.length === 0)) {
      try {
        const full = await getAuthorityIncidentById(incident.id);
        setSelectedIncident(full);
      } catch {
        // Keep baseline item on fetch failure
      }
    }
  };

  const handleCloseInspector = () => {
    setSelectedIncident(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("incident");
      next.delete("selected");
      return next;
    });
  };

  // Synchronize URL ?incident=... parameter with inspector selection
  useEffect(() => {
    if (!incidentQueryParam) return;

    const target = incidentQueryParam.toLowerCase();
    const found = incidents.find(
      (i) => i.code.toLowerCase() === target || i.id.toLowerCase() === target
    );

    if (found) {
      setSelectedIncident(found);
      if (!found.activeRecommendation && (!found.timeline || found.timeline.length === 0)) {
        void getAuthorityIncidentById(found.id).then((full) => {
          setSelectedIncident(full);
        }).catch(() => {});
      }
    } else if (!isLoading) {
      let isMounted = true;
      const fetchTarget = async () => {
        try {
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(incidentQueryParam);
          if (isUuid) {
            const inc = await getAuthorityIncidentById(incidentQueryParam);
            if (isMounted && inc) {
              setSelectedIncident(inc);
            }
          } else {
            const all = await getAuthorityIncidents({ limit: 100 });
            const matched = all.find((i) => i.code.toLowerCase() === target);
            if (isMounted && matched) {
              const fullMatched = await getAuthorityIncidentById(matched.id).catch(() => matched);
              if (isMounted) {
                setSelectedIncident(fullMatched);
              }
            }
          }
        } catch {
          // Gracefully continue if target incident is not found
        }
      };
      void fetchTarget();
      return () => {
        isMounted = false;
      };
    }
  }, [incidentQueryParam, incidents, isLoading]);

  const setTab = (newTab: FilterTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (newTab === "ALL") next.delete("tab");
      else next.set("tab", newTab);
      next.delete("page");
      return next;
    });
  };

  const setPriority = (newPriority: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (!newPriority) next.delete("priority");
      else next.set("priority", newPriority);
      next.delete("page");
      return next;
    });
  };

  const setHazard = (newHazard: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (!newHazard) next.delete("hazard");
      else next.set("hazard", newHazard);
      next.delete("page");
      return next;
    });
  };

  const setPage = (newPage: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (newPage <= 0) next.delete("page");
      else next.set("page", String(newPage));
      return next;
    });
  };

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoading(true);
    try {
      const data = await getAuthorityIncidents({
        status: tab === "ALL" || tab === "MANUAL_REVIEW" ? undefined : tab,
        priority: priorityFilter || undefined,
        hazard: hazardFilter || undefined,
        offset: page * PAGE_SIZE,
        limit: PAGE_SIZE,
      });

      // Highlight new rows on background refetches
      if (prevIdsRef.current.size > 0) {
        const newlySeen = new Set<string>();
        for (const inc of data) {
          if (!prevIdsRef.current.has(inc.id)) {
            newlySeen.add(inc.id);
          }
        }
        if (newlySeen.size > 0) {
          setNewIncidentIds(newlySeen);
          setTimeout(() => {
            setNewIncidentIds(new Set());
          }, 5000);
        }
      }
      prevIdsRef.current = new Set(data.map((i) => i.id));

      setIncidents(data);
      setLastUpdatedAt(new Date());
      setError("");
      return data;
    } catch {
      setError("Unable to load incidents.");
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [tab, priorityFilter, hazardFilter, page]);

  const refreshSelectedIncident = useCallback(async () => {
    if (selectedIncident) {
      try {
        const full = await getAuthorityIncidentById(selectedIncident.id);
        setSelectedIncident(full);
      } catch {
        // Fallback
      }
    }
    await load(false);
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

  // Polling: 8s base, 3s when analyzing; pause on hidden, immediate refetch on visible
  useEffect(() => {
    const pollInterval = hasAnalyzing ? 3000 : 8000;
    let timerId: number | null = null;

    const startTimer = () => {
      if (timerId !== null) clearInterval(timerId);
      timerId = window.setInterval(() => {
        if (!document.hidden) {
          void load(false);
        }
      }, pollInterval);
    };

    const stopTimer = () => {
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    if (!document.hidden) {
      startTimer();
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopTimer();
      } else {
        void load(false);
        startTimer();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      stopTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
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

  // Metrics computation for cards and tab counters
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
      if (tab === "ANALYZING" && item.status !== "ANALYZING") return false;
      if (tab === "PENDING_REVIEW" && item.status !== "PENDING_REVIEW") return false;
      if (tab === "SUBMITTED" && item.status !== "SUBMITTED") return false;
      if (tab === "MANUAL_REVIEW" && !item.needs_manual_review) return false;

      // Ephemeral text search query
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
  }, [incidents, tab, searchQuery]);

  return (
    <section className="flex flex-col gap-6 w-full min-w-0 text-[#172B45]" id="incidents">
      <span id="incident-queue" className="sr-only" />
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B45] tracking-tight m-0">Incident Operations</h1>
            <span className="bg-blue-50 border border-blue-200 text-[#245BD7] text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-full uppercase">LIVE TRIAGE</span>
          </div>
          <p className="text-sm text-slate-500 m-0">
            AI analysis is advisory and always requires authority review.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#22c55e] animate-pulse" />
            <span>
              {hasAnalyzing ? "AI Processing Active (Syncing 3s)" : "Live Feed Active (8s)"}
            </span>
          </div>
          {lastUpdatedAt && (
            <span className="text-xs text-slate-500 inline-flex items-center">
              Updated {lastUpdatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          )}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 bg-white border border-[#DFE6EF] rounded-lg text-xs font-semibold text-[#172B45] px-3 py-1.5 shadow-sm hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            onClick={() => void load(true)}
            disabled={isLoading}
            aria-label="Refresh incident queue"
          >
            <span>🔄</span>
            <span>{isLoading ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Error Alert Bar */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 flex items-center justify-between shadow-sm" role="alert">
          <span>⚠️ {error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="bg-transparent border-0 text-inherit cursor-pointer text-sm font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Metrics Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DFE6EF] rounded-xl p-4 sm:p-5 flex flex-col gap-1 shadow-sm hover:-translate-y-0.5 hover:border-indigo-300 transition-all">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Total Incidents</span>
            <span className="text-base">📋</span>
          </div>
          <div className="text-3xl font-extrabold text-[#172B45] font-mono leading-tight">
            {isLoading && incidents.length === 0 ? (
              <span className="inline-block w-8 h-7 bg-slate-200 rounded animate-pulse" />
            ) : (
              metrics.total
            )}
          </div>
          <div className="text-xs text-slate-500">Reported emergencies</div>
        </div>

        <div className="bg-white border border-[#DFE6EF] rounded-xl p-4 sm:p-5 flex flex-col gap-1 shadow-sm hover:-translate-y-0.5 hover:border-indigo-300 transition-all">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>In AI Triage</span>
            <span className="text-base">⏳</span>
          </div>
          <div className="text-3xl font-extrabold text-indigo-500 font-mono leading-tight">
            {isLoading && incidents.length === 0 ? (
              <span className="inline-block w-8 h-7 bg-slate-200 rounded animate-pulse" />
            ) : (
              metrics.analyzing
            )}
          </div>
          <div className="text-xs text-slate-500">Active model extraction</div>
        </div>

        <div className="bg-white border border-[#DFE6EF] rounded-xl p-4 sm:p-5 flex flex-col gap-1 shadow-sm hover:-translate-y-0.5 hover:border-indigo-300 transition-all">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Pending Review</span>
            <span className="text-base">⚡</span>
          </div>
          <div className="text-3xl font-extrabold text-amber-500 font-mono leading-tight">
            {isLoading && incidents.length === 0 ? (
              <span className="inline-block w-8 h-7 bg-slate-200 rounded animate-pulse" />
            ) : (
              metrics.pendingReview
            )}
          </div>
          <div className="text-xs text-slate-500">Awaiting dispatch review</div>
        </div>

        <div className="bg-white border border-[#DFE6EF] rounded-xl p-4 sm:p-5 flex flex-col gap-1 shadow-sm hover:-translate-y-0.5 hover:border-indigo-300 transition-all">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Manual Review</span>
            <span className="text-base">⚠️</span>
          </div>
          <div
            className={`text-3xl font-extrabold font-mono leading-tight ${metrics.manualReview > 0 ? "text-red-500" : "text-slate-400"}`}
          >
            {isLoading && incidents.length === 0 ? (
              <span className="inline-block w-8 h-7 bg-slate-200 rounded animate-pulse" />
            ) : (
              metrics.manualReview
            )}
          </div>
          <div className="text-xs text-slate-500">Fallback intervention needed</div>
        </div>
      </div>

      {/* Controls Bar: Filter Tabs & Dropdowns & Search */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#EEF2F6] border border-[#DFE6EF] p-1 rounded-xl overflow-x-auto max-w-full" role="tablist">
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "ALL"
                ? "bg-[#245BD7] text-white font-bold shadow-sm"
                : "bg-transparent text-slate-600 hover:text-[#172B45] hover:bg-black/5"
            }`}
            onClick={() => setTab("ALL")}
          >
            <span>All Incidents</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${tab === "ALL" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.total}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "ANALYZING"
                ? "bg-[#245BD7] text-white font-bold shadow-sm"
                : "bg-transparent text-slate-600 hover:text-[#172B45] hover:bg-black/5"
            }`}
            onClick={() => setTab("ANALYZING")}
          >
            <span>Analyzing</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${tab === "ANALYZING" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.analyzing}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "PENDING_REVIEW"
                ? "bg-[#245BD7] text-white font-bold shadow-sm"
                : "bg-transparent text-slate-600 hover:text-[#172B45] hover:bg-black/5"
            }`}
            onClick={() => setTab("PENDING_REVIEW")}
          >
            <span>Pending Review</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${tab === "PENDING_REVIEW" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.pendingReview}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "SUBMITTED"
                ? "bg-[#245BD7] text-white font-bold shadow-sm"
                : "bg-transparent text-slate-600 hover:text-[#172B45] hover:bg-black/5"
            }`}
            onClick={() => setTab("SUBMITTED")}
          >
            <span>Submitted</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${tab === "SUBMITTED" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.submitted}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "MANUAL_REVIEW"
                ? "bg-[#245BD7] text-white font-bold shadow-sm"
                : "bg-transparent text-slate-600 hover:text-[#172B45] hover:bg-black/5"
            }`}
            onClick={() => setTab("MANUAL_REVIEW")}
          >
            <span>Needs Manual Review</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${tab === "MANUAL_REVIEW" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.manualReview}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-white border border-[#DFE6EF] rounded-xl px-3 py-2 gap-2 min-w-[240px] shadow-sm hover:border-slate-300 focus-within:border-[#245BD7] focus-within:ring-2 focus-within:ring-[#245BD7]/15 transition-all">
            <span className="text-slate-400 text-xs">🔍</span>
            <input
              type="text"
              aria-label="Search incidents by code, hazard, or location"
              className="bg-transparent border-0 outline-none text-[#172B45] text-xs sm:text-sm w-full placeholder:text-slate-400"
              placeholder="Search code, hazard, location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="bg-transparent border-0 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 bg-white border border-[#DFE6EF] rounded-xl px-3 py-1.5 shadow-sm">
            <select
              aria-label="Filter by priority"
              className="bg-transparent border-0 outline-none text-[#172B45] text-xs sm:text-sm py-1 cursor-pointer"
              value={priorityFilter}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="">All priorities</option>
              {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <span className="text-slate-300">|</span>
            <select
              aria-label="Filter by hazard"
              className="bg-transparent border-0 outline-none text-[#172B45] text-xs sm:text-sm py-1 cursor-pointer"
              value={hazardFilter}
              onChange={(event) => setHazard(event.target.value)}
            >
              <option value="">All hazards</option>
              {[
                "BUILDING_COLLAPSE",
                "EARTHQUAKE",
                "FIRE",
                "FLOOD",
                "LANDSLIDE",
                "ROAD_ACCIDENT",
                "OTHER",
              ].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Split-pane: queue table on left, persistent inspector panel on right when selected */}
      <div className={selectedIncident ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(380px,1fr)] gap-5 items-start w-full min-w-0" : undefined}>
        <div className={selectedIncident ? "min-w-0 flex flex-col" : undefined}>
          {/* Table Card */}
          <div className="bg-white border border-[#DFE6EF] rounded-2xl overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-slate-50/80 border-b border-[#DFE6EF]">
              <span className="text-sm font-bold text-[#172B45]">Incident Queue</span>
              <span className="text-xs text-slate-500">
                Showing {filteredIncidents.length} incidents on page {page + 1}
              </span>
            </div>

            {isLoading && incidents.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-3">
                <div className="w-8 h-8 border-2 border-[#245BD7] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <div className="text-base font-bold text-[#172B45]">Loading incident queue...</div>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md m-0">
                  Retrieving real-time incident reports and triage data.
                </p>
              </div>
            ) : incidents.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-3">
                <div className="text-3xl">🛡️</div>
                <div className="text-base font-bold text-[#172B45]">No incidents reported yet.</div>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md m-0">
                  Incoming reports from citizens will appear here in real time.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto w-full">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">Incident</th>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">Priority</th>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">People</th>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">Analysis</th>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">Location</th>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">Emergency Description</th>
                      <th className="px-4 py-3 bg-slate-50/80 text-slate-500 font-bold text-[11px] uppercase tracking-wider border-b border-[#DFE6EF] whitespace-nowrap">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIncidents.map((incident) => {
                      const isRetrying = retryingId === incident.id;
                      const isNewlyAdded = newIncidentIds.has(incident.id);
                      const isSelected = selectedIncident?.id === incident.id;

                      return (
                        <tr
                          key={incident.id}
                          className={`cursor-pointer transition-colors hover:bg-slate-50/70 ${
                            isNewlyAdded ? "animate-highlight-fade" : ""
                          } ${isSelected ? "!bg-[#EAF1FF] shadow-[inset_3px_0_0_#245BD7]" : ""}`}
                          onClick={() => handleSelectIncident(incident)}
                        >
                          {/* Incident Code & Time */}
                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle">
                            <div className="flex flex-col gap-1">
                              <span className="font-mono text-xs font-bold text-[#245BD7] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md inline-block whitespace-nowrap tracking-wide">
                                {incident.code}
                              </span>
                              <span
                                className="text-[11px] text-slate-400 whitespace-nowrap"
                                title={formatExactDateTime(incident.created_at, true)}
                              >
                                {formatIncidentTimestamp(incident.created_at)}
                              </span>
                            </div>
                          </td>

                          {/* Priority */}
                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle">
                            <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase whitespace-nowrap ${getUrgencyBadgeClasses(incident.effective_priority_level)}`}>
                              {incident.effective_priority_level || "Pending"}
                              {incident.priority_score !== null && incident.priority_score !== undefined
                                ? ` · ${incident.priority_score}`
                                : ""}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle font-medium">
                            {incident.people_count === null ? "Unknown" : incident.people_count}
                          </td>

                          {/* Status */}
                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide whitespace-nowrap ${getStatusBadgeClasses(incident.status)}`}>
                              {incident.status === "ANALYZING" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                              )}
                              {incident.status}
                            </span>
                          </td>

                          {/* Analysis Column */}
                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle">
                            <div className="flex flex-col gap-1.5 max-w-[280px]">
                              {incident.status === "ANALYZING" ? (
                                <span className="inline-flex items-center gap-1.5 text-xs text-blue-600 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md">
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />
                                  AI analysis in progress...
                                </span>
                              ) : incident.needs_manual_review ? (
                                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded-md">
                                  <span>⚠️</span>
                                  <span>Analysis failed — enter details manually</span>
                                </div>
                              ) : incident.hazard_types && incident.hazard_types.length > 0 ? (
                                <>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {incident.urgency && (
                                      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase whitespace-nowrap ${getUrgencyBadgeClasses(incident.urgency)}`}>
                                        {incident.urgency}
                                      </span>
                                    )}
                                    {incident.people_count !== null && (
                                      <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                        👥 {incident.people_count}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {incident.hazard_types.map((h) => {
                                      const info = getHazardInfo(h);
                                      return (
                                        <span key={h} className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                                          <span>{info.icon}</span>
                                          <span>{info.label}</span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                </>
                              ) : (
                                <span className="text-slate-400 text-xs">
                                  {incident.status === "SUBMITTED"
                                    ? "Queued for analysis..."
                                    : "— · —"}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Location */}
                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle">
                            <div className="flex items-start gap-1.5 text-xs text-slate-600 max-w-[220px] leading-relaxed">
                              <span>📍</span>
                              <span>{incident.location_text || "—"}</span>
                            </div>
                          </td>

                          {/* Emergency Description */}
                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle">
                            <div
                              className="max-w-[480px] min-w-[240px] text-xs leading-relaxed text-[#172B45] break-words whitespace-pre-wrap"
                              title={incident.description || incident.summary || ""}
                            >
                              {incident.description || incident.summary || "—"}
                            </div>
                          </td>

                          {/* Action */}
                          <td className="px-4 py-3.5 border-b border-slate-100 text-[#172B45] align-middle">
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              {incident.needs_manual_review && (
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 text-red-600 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer hover:bg-red-100 hover:text-red-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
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
                                className="bg-blue-50 border border-blue-200 text-[#245BD7] rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer hover:bg-blue-100 hover:text-blue-700 transition-colors"
                                onClick={() => handleSelectIncident(incident)}
                              >
                                {isSelected ? "Selected ✓" : "Details"}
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

            {/* Pagination Bar */}
            <div className="flex items-center justify-end gap-3 px-4 sm:px-5 py-3 border-t border-[#DFE6EF] bg-slate-50/80">
              <button
                type="button"
                className="bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs font-semibold px-3 py-1.5 shadow-sm hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                onClick={() => setPage(page - 1)}
                disabled={page === 0 || isLoading}
              >
                ← Previous
              </button>
              <span className="text-xs text-slate-500 font-medium">
                Page {page + 1}
              </span>
              <button
                type="button"
                className="bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs font-semibold px-3 py-1.5 shadow-sm hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                onClick={() => setPage(page + 1)}
                disabled={incidents.length < PAGE_SIZE || isLoading}
              >
                Next →
              </button>
            </div>
          </div>
        </div>

        {/* Right-side persistent inspector pane */}
        {selectedIncident && (
          <div className="min-w-0 lg:sticky lg:top-[4.5rem] lg:h-[calc(100dvh-5.5rem)] max-lg:max-h-[80vh] flex flex-col">
            <IncidentDetailModal
              incident={selectedIncident}
              onClose={handleCloseInspector}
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
          </div>
        )}
      </div>
    </section>
  );
}

function IncidentQueueWithRouter() {
  const [searchParams, setSearchParams] = useSearchParams();
  return <IncidentQueueInternal searchParams={searchParams} setSearchParams={setSearchParams} />;
}

function IncidentQueueStandalone() {
  const [searchParams, setSearchParamsState] = useState(() => new URLSearchParams());

  const setSearchParams = useCallback(
    (updater: (prev: URLSearchParams) => URLSearchParams) => {
      setSearchParamsState((prev) => updater(prev));
    },
    []
  );

  return <IncidentQueueInternal searchParams={searchParams} setSearchParams={setSearchParams} />;
}

export function IncidentQueue() {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <IncidentQueueWithRouter />;
  }
  return <IncidentQueueStandalone />;
}
