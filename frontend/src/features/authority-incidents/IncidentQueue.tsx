import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInRouterContext, useSearchParams } from "react-router-dom";
import { MetricCounters } from "../../shared/components/MetricCounters";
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
      return "bg-[#EDF2FD] border border-[#BDD0F6] text-[#1E2F8F]";
    case "PENDING_REVIEW":
      return "bg-[#FFF8EB] border border-[#F1D4A5] text-[#8F530B]";
    case "SUBMITTED":
      return "bg-[#F1F4FA] border border-[#DCE2EE] text-[#46526B]";
    case "DISPATCHED":
      return "bg-[#EDF2FD] border border-[#BDD0F6] text-[#1E2F8F]";
    case "RESOLVED":
      return "bg-[#EEF9F3] border border-[#A7DFC5] text-[#11643D]";
    case "REJECTED":
      return "bg-[#FDF2F2] border border-[#F5C2C0] text-[#B42318]";
    default:
      return "bg-[#F1F4FA] border border-[#DCE2EE] text-[#46526B]";
  }
}

function getUrgencyBadgeClasses(urgency?: string | null): string {
  switch (urgency?.toUpperCase()) {
    case "CRITICAL":
      return "bg-[#FDF2F2] text-[#B42318] border border-[#F5C2C0]";
    case "HIGH":
      return "bg-[#FFF4ED] text-[#9A3412] border border-[#F6CFB8]";
    case "MEDIUM":
      return "bg-[#FFF8EB] text-[#8F530B] border border-[#F1D4A5]";
    case "LOW":
      return "bg-[#EEF9F3] text-[#11643D] border border-[#A7DFC5]";
    default:
      return "bg-[#F1F4FA] text-[#46526B] border border-[#DCE2EE]";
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
    <section className="flex flex-col gap-6 w-full min-w-0 text-[#0F1A33]" id="incidents">
      <span id="incident-queue" className="sr-only" />
      {/* Header Area */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#0F1A33] tracking-tight m-0">Incident Operations</h1>
            <span className="bg-[#EDF2FD] border border-[#BDD0F6] text-[#1E2F8F] text-[11px] font-semibold tracking-wider px-2.5 py-0.5 rounded-full uppercase">LIVE TRIAGE</span>
          </div>
          <p className="text-sm text-[#46526B] m-0">
            AI analysis is advisory and always requires authority review.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center gap-2 bg-[#EDF2FD] border border-[#BDD0F6] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1E2F8F]">
            <span className="w-2 h-2 rounded-full bg-[#15803D]" />
            <span>
              {hasAnalyzing ? "AI Processing Active (Syncing 3s)" : "Live Feed Active (8s)"}
            </span>
          </div>
          {lastUpdatedAt && (
            <span className="text-xs text-[#46526B] inline-flex items-center font-mono tabular-nums">
              Updated {lastUpdatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          )}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 bg-white border border-[#DCE2EE] rounded-lg text-xs font-semibold text-[#0F1A33] px-3 py-1.5 hover:bg-[#F6F8FC] hover:border-[#A9B7D6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[36px]"
            onClick={() => void load(true)}
            disabled={isLoading}
            aria-label="Refresh incident queue"
          >
            <span>{isLoading ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Error Alert Bar */}
      {error && (
        <div className="bg-[#FDF2F2] border border-[#F5C2C0] rounded-lg px-4 py-3 text-sm text-[#B42318] flex items-center justify-between" role="alert">
          <span>{error}</span>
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
      <MetricCounters
        ariaLabel="Incident queue summary counters"
        items={[
          {
            label: "Total Incidents",
            value: isLoading && incidents.length === 0 ? "—" : metrics.total,
            subtext: "Reported emergencies",
          },
          {
            label: "In AI Triage",
            value: isLoading && incidents.length === 0 ? "—" : metrics.analyzing,
            valueColor: "#2F49D1",
            subtext: "Active model extraction",
          },
          {
            label: "Pending Review",
            value: isLoading && incidents.length === 0 ? "—" : metrics.pendingReview,
            valueColor: "#8F530B",
            subtext: "Awaiting dispatch review",
          },
          {
            label: "Manual Review",
            value: isLoading && incidents.length === 0 ? "—" : metrics.manualReview,
            valueColor: metrics.manualReview > 0 ? "#B42318" : "#5A657C",
            subtext: "Fallback intervention needed",
          },
        ]}
      />

      {/* Controls Bar: Filter Tabs & Dropdowns & Search */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[#EDF1F8] border border-[#DCE2EE] p-1 rounded-xl overflow-x-auto max-w-full" role="tablist">
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "ALL"
                ? "bg-[#2F49D1] text-white"
                : "bg-transparent text-[#46526B] hover:text-[#0F1A33] hover:bg-black/5"
            }`}
            onClick={() => setTab("ALL")}
          >
            <span>All Incidents</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono tabular-nums ${tab === "ALL" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.total}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "ANALYZING"
                ? "bg-[#2F49D1] text-white"
                : "bg-transparent text-[#46526B] hover:text-[#0F1A33] hover:bg-black/5"
            }`}
            onClick={() => setTab("ANALYZING")}
          >
            <span>Analyzing</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono tabular-nums ${tab === "ANALYZING" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.analyzing}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "PENDING_REVIEW"
                ? "bg-[#2F49D1] text-white"
                : "bg-transparent text-[#46526B] hover:text-[#0F1A33] hover:bg-black/5"
            }`}
            onClick={() => setTab("PENDING_REVIEW")}
          >
            <span>Pending Review</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono tabular-nums ${tab === "PENDING_REVIEW" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.pendingReview}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "SUBMITTED"
                ? "bg-[#2F49D1] text-white"
                : "bg-transparent text-[#46526B] hover:text-[#0F1A33] hover:bg-black/5"
            }`}
            onClick={() => setTab("SUBMITTED")}
          >
            <span>Submitted</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono tabular-nums ${tab === "SUBMITTED" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.submitted}</span>
          </button>
          <button
            type="button"
            className={`border-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
              tab === "MANUAL_REVIEW"
                ? "bg-[#2F49D1] text-white"
                : "bg-transparent text-[#46526B] hover:text-[#0F1A33] hover:bg-black/5"
            }`}
            onClick={() => setTab("MANUAL_REVIEW")}
          >
            <span>Needs Manual Review</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono tabular-nums ${tab === "MANUAL_REVIEW" ? "bg-white/20 text-white" : "bg-black/8 text-inherit"}`}>{metrics.manualReview}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-white border border-[#DCE2EE] rounded-xl px-3 py-2 gap-2 min-w-[240px] hover:border-[#A9B7D6] focus-within:border-[#2F49D1] focus-within:ring-2 focus-within:ring-[#E8A33D]/40 transition-colors">
            <input
              type="text"
              aria-label="Search incidents by code, hazard, or location"
              className="bg-transparent border-0 outline-none text-[#0F1A33] text-xs sm:text-sm w-full placeholder:text-[#5A657C]"
              placeholder="Search code, hazard, location..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="bg-transparent border-0 text-[#5A657C] hover:text-[#0F1A33] cursor-pointer text-xs"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 bg-white border border-[#DCE2EE] rounded-xl px-3 py-1.5">
            <select
              aria-label="Filter by priority"
              className="bg-transparent border-0 outline-none text-[#0F1A33] text-xs sm:text-sm py-1 cursor-pointer"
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
            <span className="text-[#DCE2EE]">|</span>
            <select
              aria-label="Filter by hazard"
              className="bg-transparent border-0 outline-none text-[#0F1A33] text-xs sm:text-sm py-1 cursor-pointer"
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
          <div className="bg-white border border-[#DCE2EE] rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#F6F8FC] border-b border-[#DCE2EE]">
              <span className="text-sm font-semibold text-[#0F1A33]">Incident Queue</span>
              <span className="text-xs text-[#46526B] font-mono tabular-nums">
                Showing {filteredIncidents.length} incidents on page {page + 1}
              </span>
            </div>

            {isLoading && incidents.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-3">
                <div className="w-7 h-7 border-2 border-[#2F49D1] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <div className="text-base font-semibold text-[#0F1A33]">Loading incident queue...</div>
                <p className="text-xs sm:text-sm text-[#46526B] max-w-md m-0">
                  Retrieving incident reports and triage data.
                </p>
              </div>
            ) : incidents.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center justify-center gap-3">
                <div className="text-base font-semibold text-[#0F1A33]">No incidents reported yet.</div>
                <p className="text-xs sm:text-sm text-[#46526B] max-w-md m-0">
                  Incoming reports from citizens will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto w-full">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">Incident</th>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">Priority</th>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">People</th>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">Analysis</th>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">Location</th>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">Emergency Description</th>
                      <th className="px-4 py-3 bg-[#F6F8FC] text-[#46526B] font-semibold text-[11px] uppercase tracking-wider border-b border-[#DCE2EE] whitespace-nowrap">Action</th>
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
                          className={`cursor-pointer transition-colors hover:bg-[#F6F8FC] ${
                            isNewlyAdded ? "bg-[#F5F8FE]" : ""
                          } ${isSelected ? "!bg-[#EDF2FD] shadow-[inset_3px_0_0_#2F49D1]" : ""}`}
                          onClick={() => handleSelectIncident(incident)}
                        >
                          {/* Incident Code & Time */}
                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle">
                            <div className="flex flex-col gap-1">
                              <span className="font-mono text-xs font-semibold text-[#1E2F8F] bg-[#EDF2FD] border border-[#BDD0F6] px-2 py-0.5 rounded-md inline-block whitespace-nowrap tracking-wide">
                                {incident.code}
                              </span>
                              <span
                                className="text-[11px] text-[#5A657C] whitespace-nowrap font-mono tabular-nums"
                                title={formatExactDateTime(incident.created_at, true)}
                              >
                                {formatIncidentTimestamp(incident.created_at)}
                              </span>
                            </div>
                          </td>

                          {/* Priority */}
                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle">
                            <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap tabular-nums ${getUrgencyBadgeClasses(incident.effective_priority_level)}`}>
                              {incident.effective_priority_level || "Pending"}
                              {incident.priority_score !== null && incident.priority_score !== undefined
                                ? ` · ${incident.priority_score}`
                                : ""}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle font-medium tabular-nums">
                            {incident.people_count === null ? "Unknown" : incident.people_count}
                          </td>

                          {/* Status */}
                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide whitespace-nowrap ${getStatusBadgeClasses(incident.status)}`}>
                              {incident.status === "ANALYZING" && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#2F49D1]" />
                              )}
                              {incident.status}
                            </span>
                          </td>

                          {/* Analysis Column */}
                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle">
                            <div className="flex flex-col gap-1.5 max-w-[280px]">
                              {incident.status === "ANALYZING" ? (
                                <span className="inline-flex items-center gap-1.5 text-xs text-[#1E2F8F] bg-[#EDF2FD] border border-[#BDD0F6] px-2.5 py-1 rounded-md">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#2F49D1]" />
                                  AI analysis in progress...
                                </span>
                              ) : incident.needs_manual_review ? (
                                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B42318] bg-[#FDF2F2] border border-[#F5C2C0] px-2.5 py-1 rounded-md">
                                  <span>Analysis failed — enter details manually</span>
                                </div>
                              ) : incident.hazard_types && incident.hazard_types.length > 0 ? (
                                <>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {incident.urgency && (
                                      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap ${getUrgencyBadgeClasses(incident.urgency)}`}>
                                        {incident.urgency}
                                      </span>
                                    )}
                                    {incident.people_count !== null && (
                                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E2F8F] bg-[#EDF2FD] border border-[#BDD0F6] px-2 py-0.5 rounded-md tabular-nums">
                                        {incident.people_count} affected
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {incident.hazard_types.map((h) => {
                                      const info = getHazardInfo(h);
                                      return (
                                        <span key={h} className="inline-flex items-center gap-1 text-xs font-medium text-[#33405C] bg-[#F1F4FA] border border-[#DCE2EE] px-2 py-0.5 rounded-md">
                                          <span>{info.icon}</span>
                                          <span>{info.label}</span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                </>
                              ) : (
                                <span className="text-[#5A657C] text-xs">
                                  {incident.status === "SUBMITTED"
                                    ? "Queued for analysis..."
                                    : "— · —"}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Location */}
                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle">
                            <div className="flex items-start gap-1.5 text-xs text-[#46526B] max-w-[220px] leading-relaxed">
                              <span>{incident.location_text || "—"}</span>
                            </div>
                          </td>

                          {/* Emergency Description */}
                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle">
                            <div
                              className="max-w-[480px] min-w-[240px] text-xs leading-relaxed text-[#0F1A33] break-words whitespace-pre-wrap"
                              title={incident.description || incident.summary || ""}
                            >
                              {incident.description || incident.summary || "—"}
                            </div>
                          </td>

                          {/* Action */}
                          <td className="px-4 py-3.5 border-b border-[#E6EAF3] text-[#0F1A33] align-middle">
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              {incident.needs_manual_review && (
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1.5 bg-[#FDF2F2] border border-[#F5C2C0] text-[#B42318] rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer hover:bg-[#FCE8E6] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleRetry(incident);
                                  }}
                                  disabled={isRetrying}
                                  title="Re-run AI analysis pipeline"
                                >
                                  <span>{isRetrying ? "Retrying..." : "Retry AI analysis"}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                className="bg-[#EDF2FD] border border-[#BDD0F6] text-[#1E2F8F] rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer hover:bg-[#E1EAFC] transition-colors"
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
            <div className="flex items-center justify-end gap-3 px-4 sm:px-5 py-3 border-t border-[#DCE2EE] bg-[#F6F8FC]">
              <button
                type="button"
                className="bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs font-semibold px-3 py-1.5 hover:bg-[#F1F4FA] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                onClick={() => setPage(page - 1)}
                disabled={page === 0 || isLoading}
              >
                ← Previous
              </button>
              <span className="text-xs text-[#46526B] font-medium tabular-nums">
                Page {page + 1}
              </span>
              <button
                type="button"
                className="bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs font-semibold px-3 py-1.5 hover:bg-[#F1F4FA] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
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
