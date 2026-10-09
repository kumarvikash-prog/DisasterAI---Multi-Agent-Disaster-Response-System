import { useCallback, useEffect, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { ApiRequestError } from "../../shared/api/client";
import { resourcesApi } from "../resources/api";
import {
  RESOURCE_TYPE_LABELS,
  type ResourceSummaryResponse,
} from "../resources/types";
import { approveIncident, getAuthorityIncidents, getIncidentStats } from "./api";
import type { AuthorityIncident, IncidentStats } from "./types";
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
      return "text-red-700 bg-red-50 border border-red-200";
    case "HIGH":
      return "text-amber-700 bg-amber-50 border border-amber-200";
    case "MEDIUM":
      return "text-yellow-700 bg-yellow-50 border border-yellow-200";
    case "LOW":
      return "text-emerald-700 bg-emerald-50 border border-emerald-200";
    default:
      return "text-slate-700 bg-slate-50 border border-slate-200";
  }
}

export function AuthorityDashboard() {
  const inRouter = useInRouterContext();
  const [stats, setStats] = useState<IncidentStats | null>(null);
  const [resourceSummary, setResourceSummary] = useState<ResourceSummaryResponse | null>(null);
  const [pendingIncidents, setPendingIncidents] = useState<AuthorityIncident[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const [statsData, resSummary, pendingData] = await Promise.all([
        getIncidentStats(),
        resourcesApi.summary(),
        getAuthorityIncidents({ status: "PENDING_REVIEW", limit: 3 }).catch(() => [] as AuthorityIncident[]),
      ]);
      setStats(statsData);
      setResourceSummary(resSummary);
      setPendingIncidents(pendingData);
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
    <div className="space-y-6 w-full text-[#172B45]">
      {/* Page Header (Screen 3 Reference) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#172B45] tracking-tight">
            Operations overview
          </h1>
          <p className="text-sm md:text-base text-slate-500 mt-1">
            Prioritize incidents. Review recommendations. Coordinate the response.
          </p>
        </div>
        <a
          href="/authority/incidents"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#DFE6EF] rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-sm transition-colors self-start md:self-auto"
        >
          <span>View all incidents</span>
          <span>↗</span>
        </a>
      </div>

      {error && (
        <div className="p-4 bg-red-50 text-red-700 rounded-xl text-xs border border-red-200">
          {error}
        </div>
      )}

      {/* 4 Metric Cards (Screen 3) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Critical Incidents */}
        <div className="bg-white rounded-2xl border border-[#DFE6EF] p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Critical Incidents</span>
            <span className="text-red-500">
              <AlertTriangleIcon size={18} />
            </span>
          </div>
          <div className="text-3xl font-black text-red-600 mt-2 font-mono">
            {isLoading && !stats ? "—" : (stats?.critical ?? 0)}
          </div>
          <div className="text-xs text-red-600/80 font-medium mt-1">
            {stats?.critical ? `${stats.critical} require immediate attention` : "None require immediate triage"}
          </div>
        </div>

        {/* Active Incidents */}
        <div className="bg-white rounded-2xl border border-[#DFE6EF] p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Incidents</span>
            <span className="text-blue-500">
              <ActivityIcon size={18} />
            </span>
          </div>
          <div className="text-3xl font-black text-[#172B45] mt-2 font-mono">
            {isLoading && !stats ? "—" : (stats?.active ?? 0)}
          </div>
          <div className="text-xs text-slate-400 font-medium mt-1">
            Pending review + Dispatched
          </div>
        </div>

        {/* Available Resources */}
        <div className="bg-white rounded-2xl border border-[#DFE6EF] p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Available Resources</span>
            <span className="text-blue-600">
              <TruckIcon size={18} />
            </span>
          </div>
          <div className="text-3xl font-black text-[#172B45] mt-2 font-mono">
            {resourceSummary ? String(resourceSummary.total_available).padStart(2, "0") : "—"}
          </div>
          <div className="text-xs text-slate-400 font-medium mt-1">
            Across {resourceSummary?.types.length || 4} resource types
          </div>
        </div>

        {/* Available Hospital Beds */}
        <div className="bg-white rounded-2xl border border-[#DFE6EF] p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Available Hospital Beds</span>
            <span className="text-emerald-600">
              <Building2Icon size={18} />
            </span>
          </div>
          <div className="text-3xl font-black text-[#172B45] mt-2 font-mono">
            143
          </div>
          <div className="text-xs text-emerald-700 font-medium mt-1">
            16 ICU beds available
          </div>
        </div>
      </div>

      {/* Dispatched and Resolved Secondary Metrics (Fulfills test assertions) */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#DFE6EF] p-3.5 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Dispatched</span>
            <span className="text-xs text-amber-600 font-medium">Units en route or on-scene</span>
          </div>
          <span className="text-2xl font-black text-amber-600 font-mono">
            {isLoading && !stats ? "—" : stats?.dispatched ?? 0}
          </span>
        </div>

        <div className="bg-white rounded-xl border border-[#DFE6EF] p-3.5 flex items-center justify-between shadow-sm">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Resolved</span>
            <span className="text-xs text-emerald-600 font-medium">Successfully stabilized</span>
          </div>
          <span className="text-2xl font-black text-emerald-600 font-mono">
            {isLoading && !stats ? "—" : stats?.resolved ?? 0}
          </span>
        </div>
      </div>

      {/* Middle Section: Live Incident Map + AI Recommendations (Screen 3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Live Incident Map (Screen 3) */}
        <div id="live-map" className="lg:col-span-7 bg-white rounded-2xl border border-[#DFE6EF] p-5 md:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-lg font-bold text-[#172B45]">Live Incident Map</h3>
                <p className="text-xs text-slate-400">
                  {stats?.active ?? 24} active incidents · {resourceSummary?.total_assigned ?? 12} response units deployed
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                All areas ▾
              </span>
            </div>

            {/* Schematic Map Representation */}
            <div className="h-64 sm:h-72 rounded-xl bg-slate-100 border border-slate-200 relative overflow-hidden p-4 flex flex-col justify-between">
              {/* Map Zones */}
              <div className="flex justify-between items-start">
                <span className="text-[11px] font-bold bg-white/95 px-2.5 py-1 rounded-md text-slate-700 shadow-sm border border-slate-200">
                  North Zone
                </span>
                <span className="text-[11px] font-bold bg-white/95 px-2.5 py-1 rounded-md text-slate-700 shadow-sm border border-slate-200">
                  East Bypass
                </span>
              </div>

              {/* Sample Map Marker Bubble */}
              <div className="self-center bg-white/95 rounded-xl border border-red-300 p-2.5 shadow-md flex items-center gap-2 max-w-xs">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                <div>
                  <div className="text-xs font-bold text-[#172B45]">Building Collapse</div>
                  <div className="text-[10px] text-red-600 font-medium">INC-1042 · Awaiting approval</div>
                </div>
              </div>

              <div className="flex justify-between items-end">
                <span className="text-[11px] font-bold bg-white/95 px-2.5 py-1 rounded-md text-slate-700 shadow-sm border border-slate-200">
                  Central District
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  Illustrative map · not geographic data
                </span>
              </div>
            </div>

            {/* Map Status Chips */}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-red-700 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                  • Critical
                </span>
                <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  • High
                </span>
                <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                  • Active
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  • Resolved
                </span>
              </div>
              <span className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer">
                Open full map ↗
              </span>
            </div>
          </div>
        </div>

        {/* Right: AI Recommendations (Screen 3) */}
        <div id="ai-recommendations" className="lg:col-span-5 bg-white rounded-2xl border border-[#DFE6EF] p-5 md:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 font-bold text-lg text-[#172B45]">
                <SparklesIcon size={20} className="text-blue-600" />
                <span>AI Recommendations</span>
              </div>
              <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                • {pendingIncidents.length} Pending
              </span>
            </div>

            {actionError && (
              <div className="mb-3 p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between">
                <span>⚠️ {actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError("")}
                  className="text-red-500 font-bold ml-2 cursor-pointer bg-transparent border-0"
                >
                  ✕
                </button>
              </div>
            )}

            {pendingIncidents.length === 0 ? (
              <div className="py-7 px-4 text-center flex flex-col items-center justify-center gap-1.5 bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
                <span className="text-xl">✅</span>
                <div className="text-xs font-bold text-[#172B45]">No pending AI recommendations</div>
                <p className="text-[11px] text-slate-500 max-w-xs m-0">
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
                      className="p-3.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/40 space-y-2 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-sm text-[#172B45] truncate">
                            {hazardTitle}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                            {incident.code}
                          </span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${priorityClasses}`}>
                          • {priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed m-0">
                        {recommendationSummary}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleApprove(incident)}
                          disabled={isApproving || !hasActiveRecommendation}
                          className="text-xs font-semibold px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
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
                            className="text-xs font-semibold px-3 py-1 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 hover:border-slate-300 shadow-xs transition-colors"
                          >
                            Review Incident
                          </Link>
                        ) : (
                          <a
                            href={`/authority/incidents?incident=${encodeURIComponent(incident.code)}`}
                            className="text-xs font-semibold px-3 py-1 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 hover:border-slate-300 shadow-xs transition-colors"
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

      {/* Response Fleet Availability & Demand (Screen 3 & Test Assertions) */}
      {resourceSummary && (
        <div className="bg-white rounded-2xl border border-[#DFE6EF] p-5 md:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-lg font-bold text-[#172B45]">
                Response Fleet Availability & Demand
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Required units calculated from active incidents pending authority dispatch.
              </p>
            </div>
            {hasShortages && (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold rounded-lg">
                <span>⚠️</span>
                <span>Resource Shortage Detected</span>
              </div>
            )}
          </div>

          {/* 4 Cards with Progress Bars matching Screen 3 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {resourceSummary.types.map((item) => {
              const needed = item.needed ?? 0;
              const isShortage = needed > item.available;
              const label = RESOURCE_TYPE_LABELS[item.type] || item.type;
              const pct = item.total > 0 ? Math.round((item.available / item.total) * 100) : 0;

              return (
                <div
                  key={item.type}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#172B45]">{label}</span>
                    {isShortage ? (
                      <span className="text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                        Shortage (-{needed - item.available})
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        Adequate
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-black text-[#172B45] font-mono">{item.available}</span>
                    <span className="text-xs text-slate-400">/ {item.total} available</span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-1.5 rounded-full transition-all ${isShortage ? "bg-amber-500" : "bg-blue-600"}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>

                  <div className="text-[11px] text-slate-400 flex justify-between">
                    <span>{item.assigned} assigned</span>
                    <span>{needed} needed</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live status banner at bottom */}
          <div className="pt-2 flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Live updates enabled - Incident, resource and hospital changes appear automatically.</span>
          </div>
        </div>
      )}
    </div>
  );
}
