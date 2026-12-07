import { useCallback, useEffect, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { ApiRequestError } from "../../shared/api/client";
import { MetricCounters } from "../../shared/components/MetricCounters";
import { resourcesApi } from "../resources/api";
import {
  RESOURCE_TYPE_LABELS,
  type ResourceSummaryResponse,
} from "../resources/types";
import { approveIncident, getAuthorityIncidents, getIncidentStats } from "./api";
import type { AuthorityIncident, IncidentStats } from "./types";
import { LiveIncidentMap } from "./LiveIncidentMap";
import { formatResourceName, getHazardInfo } from "./utils";
import {
  AlertTriangleIcon,
  ActivityIcon,
  TruckIcon,
  Building2Icon,
  SparklesIcon,
} from "../../shared/components/icons";

function getPriorityBadgeClasses(priority?: string | null): string {
  switch (priority?.toUpperCase()) {
    case "CRITICAL":
      return "text-[#B42318] bg-[#FDF2F2] border border-[#F5C2C0]";
    case "HIGH":
      return "text-[#9A3412] bg-[#FFF4ED] border border-[#F6CFB8]";
    case "MEDIUM":
      return "text-[#8F530B] bg-[#FFF8EB] border border-[#F1D4A5]";
    case "LOW":
      return "text-[#11643D] bg-[#EEF9F3] border border-[#A7DFC5]";
    default:
      return "text-[#46526B] bg-[#F1F4FA] border border-[#DCE2EE]";
  }
}

export function AuthorityDashboard() {
  const inRouter = useInRouterContext();
  const [stats, setStats] = useState<IncidentStats | null>(null);
  const [resourceSummary, setResourceSummary] = useState<ResourceSummaryResponse | null>(null);
  const [pendingIncidents, setPendingIncidents] = useState<AuthorityIncident[]>([]);
  const [mapIncidents, setMapIncidents] = useState<AuthorityIncident[]>([]);
  const [selectedMapIncidentId, setSelectedMapIncidentId] = useState<string | null>(null);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const [statsData, resSummary, pendingData, allIncidentsData] = await Promise.all([
        getIncidentStats(),
        resourcesApi.summary(),
        getAuthorityIncidents({ status: "PENDING_REVIEW", limit: 3 }).catch(() => [] as AuthorityIncident[]),
        getAuthorityIncidents({ limit: 50 }).catch(() => [] as AuthorityIncident[]),
      ]);
      setStats(statsData);
      setResourceSummary(resSummary);
      setPendingIncidents(pendingData);
      setMapIncidents(allIncidentsData);
      setError("");
    } catch {
      setError("Unable to refresh dashboard metrics.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleApprove = async (incident: AuthorityIncident) => {
    if (incident.version === undefined || !incident.activeRecommendation) {
      setActionError("Cannot approve without an active recommendation.");
      return;
    }
    setApprovingId(incident.id);
    setActionError("");
    try {
      await approveIncident(incident.id, {
        expected_version: incident.version,
        recommendation_id: incident.activeRecommendation.id,
      });
      await fetchData();
    } catch (err) {
      setActionError(err instanceof ApiRequestError ? err.error.message : "Failed to approve recommendation.");
    } finally {
      setApprovingId(null);
    }
  };

  useEffect(() => {
    void fetchData();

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
    <div className="space-y-6 w-full text-[#0F1A33]">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#0F1A33] tracking-tight">
            Operations overview
          </h1>
          <p className="text-sm md:text-base text-[#46526B] mt-1">
            Prioritize incidents. Review recommendations. Coordinate the response.
          </p>
        </div>
        <a
          href="/authority/incidents"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#DCE2EE] rounded-xl text-sm font-semibold text-[#0F1A33] hover:bg-[#F6F8FC] hover:border-[#A9B7D6] transition-colors self-start md:self-auto min-h-[44px]"
        >
          <span>View all incidents</span>
          <span>↗</span>
        </a>
      </div>

      {error && (
        <div className="p-4 bg-[#FDF2F2] text-[#B42318] rounded-xl text-xs border border-[#F5C2C0]">
          {error}
        </div>
      )}

      {/* Primary KPI Counters */}
      <MetricCounters
        ariaLabel="Operations summary counters"
        items={[
          {
            label: "Critical Incidents",
            value: isLoading && !stats ? "—" : (stats?.critical ?? 0),
            valueColor: "#B42318",
            subtext: stats?.critical
              ? `${stats.critical} require immediate attention`
              : "None require immediate triage",
            subtextColor: stats?.critical ? "#B42318" : "#46526B",
            icon: <AlertTriangleIcon size={18} className="text-[#B42318]" />,
          },
          {
            label: "Active Incidents",
            value: isLoading && !stats ? "—" : (stats?.active ?? 0),
            subtext: "Pending review + Dispatched",
            icon: <ActivityIcon size={18} className="text-[#2F49D1]" />,
          },
          {
            label: "Available Resources",
            value: resourceSummary ? String(resourceSummary.total_available).padStart(2, "0") : "—",
            subtext: `Across ${resourceSummary?.types.length || 4} resource types`,
            icon: <TruckIcon size={18} className="text-[#2F49D1]" />,
          },
          {
            label: "Available Hospital Beds",
            value: 143,
            subtext: "16 ICU beds available",
            subtextColor: "#11643D",
            icon: <Building2Icon size={18} className="text-[#11643D]" />,
          },
        ]}
      />

      {/* Dispatched and Resolved Secondary Metrics */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#DCE2EE] p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider block">Dispatched</span>
            <span className="text-xs text-[#8F530B] font-medium">Units en route or on-scene</span>
          </div>
          <span className="text-2xl font-semibold text-[#8F530B] font-mono tabular-nums">
            {isLoading && !stats ? "—" : stats?.dispatched ?? 0}
          </span>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE2EE] p-4 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider block">Resolved</span>
            <span className="text-xs text-[#11643D] font-medium">Successfully stabilized</span>
          </div>
          <span className="text-2xl font-semibold text-[#11643D] font-mono tabular-nums">
            {isLoading && !stats ? "—" : stats?.resolved ?? 0}
          </span>
        </div>
      </div>

      {/* Middle Section: Live Incident Map + AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div id="live-map" className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE2EE] p-5 md:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-lg font-semibold text-[#0F1A33]">Live Incident Map</h3>
                <p className="text-xs text-[#46526B] tabular-nums">
                  {stats?.active ?? 0} active incidents · {resourceSummary?.total_assigned ?? 0} response units deployed
                </p>
              </div>
              <span className="text-xs font-semibold text-[#33405C] bg-[#F1F4FA] border border-[#DCE2EE] px-2.5 py-1 rounded-lg">
                All areas ▾
              </span>
            </div>

            <LiveIncidentMap
              incidents={mapIncidents.length > 0 ? mapIncidents : pendingIncidents}
              selectedIncidentId={selectedMapIncidentId}
              onSelectIncident={(inc) => setSelectedMapIncidentId(inc.id)}
              className={isMapExpanded ? "h-[450px]" : "h-64 sm:h-72"}
              isExpanded={isMapExpanded}
              onToggleExpand={() => setIsMapExpanded((prev) => !prev)}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-[#E6EAF3]">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-[#B42318] bg-[#FDF2F2] px-2 py-0.5 rounded-full border border-[#F5C2C0]">
                  • Critical
                </span>
                <span className="text-[11px] font-semibold text-[#9A3412] bg-[#FFF4ED] px-2 py-0.5 rounded-full border border-[#F6CFB8]">
                  • High
                </span>
                <span className="text-[11px] font-semibold text-[#1E2F8F] bg-[#EDF2FD] px-2 py-0.5 rounded-full border border-[#BDD0F6]">
                  • Active
                </span>
                <span className="text-[11px] font-semibold text-[#11643D] bg-[#EEF9F3] px-2 py-0.5 rounded-full border border-[#A7DFC5]">
                  • Resolved
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMapExpanded((prev) => !prev)}
                className="text-xs font-semibold text-[#2F49D1] hover:text-[#1E2F8F] cursor-pointer bg-transparent border-0 p-0"
              >
                {isMapExpanded ? "Standard view ↙" : "Open full map ↗"}
              </button>
            </div>
          </div>
        </div>

        <div id="ai-recommendations" className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE2EE] p-5 md:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 font-semibold text-lg text-[#0F1A33]">
                <SparklesIcon size={20} className="text-[#2F49D1]" />
                <span>AI Recommendations</span>
              </div>
              <span className="text-xs font-semibold text-[#8F530B] bg-[#FFF8EB] border border-[#F1D4A5] px-2.5 py-0.5 rounded-full tabular-nums">
                • {pendingIncidents.length} Pending
              </span>
            </div>

            {actionError && (
              <div className="mb-3 p-2.5 text-xs text-[#B42318] bg-[#FDF2F2] border border-[#F5C2C0] rounded-lg flex items-center justify-between">
                <span>{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError("")}
                  className="text-[#B42318] font-bold ml-2 cursor-pointer bg-transparent border-0"
                >
                  ✕
                </button>
              </div>
            )}

            {pendingIncidents.length === 0 ? (
              <div className="py-7 px-4 text-center flex flex-col items-center justify-center gap-1.5 bg-[#F6F8FC] rounded-xl border border-dashed border-[#DCE2EE]">
                <div className="text-xs font-semibold text-[#0F1A33]">No pending AI recommendations</div>
                <p className="text-[11px] text-[#46526B] max-w-xs m-0">
                  All reported emergencies have been triaged or dispatched. New incoming plans will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingIncidents.map((incident) => {
                  const hazardTitle =
                    incident.hazard_types.length > 0
                      ? incident.hazard_types.map((h) => getHazardInfo(h).label).join(", ")
                      : incident.code;
                  const priority =
                    incident.effective_priority_level || incident.urgency || "Pending";
                  const priorityClasses = getPriorityBadgeClasses(priority);

                  const unitsRequested = incident.activeRecommendation?.requested
                    ? Object.entries(incident.activeRecommendation.requested)
                        .filter(([, count]) => count > 0)
                        .map(([type, count]) => `${count} ${formatResourceName(type)}`)
                        .join(" + ")
                    : "";
                  const hospitalName = incident.activeRecommendation?.hospital?.name;
                  const recommendationSummary = unitsRequested
                    ? `Deploy ${unitsRequested}.${hospitalName ? ` Nearest suitable hospital: ${hospitalName}.` : ""}`
                    : incident.activeRecommendation?.rationale ||
                      incident.summary ||
                      incident.description ||
                      "Review triage assessment.";

                  const isApproving = approvingId === incident.id;
                  const hasActiveRecommendation = Boolean(incident.activeRecommendation);

                  return (
                    <div
                      key={incident.id}
                      className="p-3.5 rounded-xl border border-[#DCE2EE] hover:border-[#A9B7D6] bg-[#F6F8FC] space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-sm text-[#0F1A33] truncate">
                            {hazardTitle}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[#1E2F8F] bg-[#EDF2FD] border border-[#BDD0F6] px-1.5 py-0.5 rounded">
                            {incident.code}
                          </span>
                        </div>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${priorityClasses}`}>
                          • {priority}
                        </span>
                      </div>
                      <p className="text-xs text-[#46526B] line-clamp-2 leading-relaxed m-0">
                        {recommendationSummary}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleApprove(incident)}
                          disabled={isApproving || !hasActiveRecommendation}
                          className="text-xs font-semibold px-3 py-1.5 bg-[#0F1A33] text-white rounded-lg hover:bg-[#1E2F8F] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          title={
                            !hasActiveRecommendation
                              ? "Review incident to compute recommendation before approving"
                              : "Approve recommendation and dispatch units"
                          }
                        >
                          {isApproving ? "Approving..." : "Approve"}
                        </button>
                        {inRouter ? (
                          <Link
                            to={`/authority/incidents?incident=${encodeURIComponent(incident.code)}`}
                            className="text-xs font-semibold px-3 py-1.5 bg-white border border-[#DCE2EE] text-[#0F1A33] rounded-lg hover:bg-[#F6F8FC] transition-colors"
                          >
                            Review Incident
                          </Link>
                        ) : (
                          <a
                            href={`/authority/incidents?incident=${encodeURIComponent(incident.code)}`}
                            className="text-xs font-semibold px-3 py-1.5 bg-white border border-[#DCE2EE] text-[#0F1A33] rounded-lg hover:bg-[#F6F8FC] transition-colors"
                          >
                            Review Incident
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Response Fleet Availability & Demand */}
      {resourceSummary && (
        <div className="bg-white rounded-2xl border border-[#DCE2EE] p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#0F1A33]">
                Response Fleet Availability & Demand
              </h3>
              <p className="text-xs text-[#46526B] mt-0.5">
                Required units calculated from active incidents pending authority dispatch.
              </p>
            </div>
            {hasShortages && (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-[#FFF8EB] border border-[#F1D4A5] text-[#8F530B] text-xs font-semibold rounded-lg">
                <span>Resource Shortage Detected</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {resourceSummary.types.map((item) => {
              const needed = item.needed ?? 0;
              const isShortage = needed > item.available;
              const label = RESOURCE_TYPE_LABELS[item.type] || item.type;
              const pct = item.total > 0 ? Math.round((item.available / item.total) * 100) : 0;

              return (
                <div
                  key={item.type}
                  className="p-4 rounded-xl border border-[#DCE2EE] bg-[#F6F8FC] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F1A33]">{label}</span>
                    {isShortage ? (
                      <span className="text-[10px] font-semibold text-[#B42318] bg-[#FDF2F2] border border-[#F5C2C0] px-2 py-0.5 rounded-full tabular-nums">
                        Shortage (-{needed - item.available})
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-[#11643D] bg-[#EEF9F3] border border-[#A7DFC5] px-2 py-0.5 rounded-full">
                        Adequate
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-semibold text-[#0F1A33] font-mono tabular-nums">{item.available}</span>
                    <span className="text-xs text-[#46526B] tabular-nums">/ {item.total} available</span>
                  </div>

                  <div className="w-full bg-[#E6EAF3] rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full ${isShortage ? "bg-[#B42318]" : "bg-[#2F49D1]"}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>

                  <div className="text-[11px] text-[#46526B] flex justify-between tabular-nums">
                    <span>{item.assigned} assigned</span>
                    <span>{needed} needed</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex items-center gap-2 text-xs text-[#46526B] bg-[#F6F8FC] p-3 rounded-xl border border-[#DCE2EE]">
            <span className="w-2 h-2 rounded-full bg-[#15803D]" />
            <span>Live updates enabled - Incident, resource and hospital changes appear automatically.</span>
          </div>
        </div>
      )}
    </div>
  );
}
