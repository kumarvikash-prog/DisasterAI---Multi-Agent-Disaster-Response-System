import { useEffect, useMemo, useRef, useState } from "react";
import type { AuthorityIncident, TriageUpdatePayload } from "./types";
import {
  formatExactDateTime,
  formatIncidentTimestamp,
  formatResourceName,
  getHazardInfo,
} from "./utils";
import {
  ExternalLinkIcon,
  MapIcon,
  MapPinIcon,
} from "../../shared/components/icons";

const RESOURCE_TYPES = ["ambulance", "fire_truck", "rescue_team", "medical_team"] as const;

type ResourceType = (typeof RESOURCE_TYPES)[number];
type ResourceCounts = Record<ResourceType, number>;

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

function getSavedResourceCounts(incident: AuthorityIncident | null): ResourceCounts {
  const incidentCounts = incident?.required_resources ?? {};
  const recommendationCounts = incident?.activeRecommendation?.requested ?? {};

  // The active recommendation is the saved plan being reviewed. Incident-level
  // values may still contain the earlier raw AI extraction, so only use them
  // where the active plan has no value for that resource.
  return {
    ambulance: recommendationCounts.ambulance ?? incidentCounts.ambulance ?? 0,
    fire_truck: recommendationCounts.fire_truck ?? incidentCounts.fire_truck ?? 0,
    rescue_team: recommendationCounts.rescue_team ?? incidentCounts.rescue_team ?? 0,
    medical_team: recommendationCounts.medical_team ?? incidentCounts.medical_team ?? 0,
  };
}

function hasSavedResourceCounts(incident: AuthorityIncident): boolean {
  const incidentCounts = incident.required_resources;
  const recommendationCounts = incident.activeRecommendation?.requested ?? {};
  return RESOURCE_TYPES.some(
    (resource) => incidentCounts[resource] !== undefined || recommendationCounts[resource] !== undefined,
  );
}

interface IncidentDetailModalProps {
  incident: AuthorityIncident | null;
  onClose: () => void;
  onRetry: (incident: AuthorityIncident) => Promise<void>;
  isRetrying: boolean;
  onSaveTriage: (incident: AuthorityIncident, payload: Omit<TriageUpdatePayload, "expected_version">) => Promise<void>;
  isSaving: boolean;
  validationError: string;
  onApprove?: (incident: AuthorityIncident) => Promise<boolean>;
  onReject?: (incident: AuthorityIncident, reason: string) => Promise<boolean>;
  onResolve?: (incident: AuthorityIncident, note: string) => Promise<boolean>;
  isLifecycleSubmitting?: boolean;
  lifecycleError?: string;
  onRefresh?: () => Promise<void>;
}

type LifecycleAction = "approve" | "reject" | "resolve";

function readableAction(action: string): string {
  return action.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function timelineDetail(action: string, details: Record<string, unknown>): string | null {
  const resourceIds = details.resource_ids;
  if ((action === "UNITS_ASSIGNED" || action === "UNITS_RELEASED") && Array.isArray(resourceIds)) {
    return `${resourceIds.length} response unit${resourceIds.length === 1 ? "" : "s"} ${action === "UNITS_ASSIGNED" ? "assigned" : "released"}.`;
  }
  if (action === "INCIDENT_APPROVED") return "Dispatch approved by authority.";
  if (action === "INCIDENT_REJECTED") return "Incident marked as not confirmed.";
  if (action === "INCIDENT_RESOLVED") return "Incident marked as resolved.";
  if (action === "TRIAGE_UPDATED") return "Triage recommendation updated.";
  return null;
}

export function IncidentDetailModal({
  incident,
  onClose,
  onRetry,
  isRetrying,
  onSaveTriage,
  isSaving,
  validationError,
  onApprove,
  onReject,
  onResolve,
  isLifecycleSubmitting = false,
  lifecycleError = "",
  onRefresh,
}: IncidentDetailModalProps) {
  const [peopleCount, setPeopleCount] = useState(
    incident?.people_count === null || incident?.people_count === undefined
      ? ""
      : String(incident.people_count)
  );
  const [hazards, setHazards] = useState(incident?.hazard_types.join(", ") || "");
  const [riskFlags, setRiskFlags] = useState(incident?.risk_flags.join(", ") || "");
  const [urgency, setUrgency] = useState(incident?.urgency || "");
  const [overrideLevel, setOverrideLevel] = useState(incident?.priority_override_level || "");
  const [overrideReason, setOverrideReason] = useState(incident?.priority_override_reason || "");
  const [resourceCounts, setResourceCounts] = useState<ResourceCounts>(() => getSavedResourceCounts(incident));
  const [resourceCountsTouched, setResourceCountsTouched] = useState(false);
  const [pendingAction, setPendingAction] = useState<LifecycleAction | null>(null);
  const [actionNote, setActionNote] = useState("");
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [showAllTimeline, setShowAllTimeline] = useState(false);

  const selectedUnits = useMemo(
    () => incident?.activeRecommendation?.selected_units ?? [],
    [incident?.activeRecommendation?.selected_units]
  );
  const groupedSelectedUnits = useMemo(() => {
    const typeOrder = ["AMBULANCE", "MEDICAL_TEAM", "RESCUE_TEAM", "FIRE_TRUCK"];
    const groups: Record<
      string,
      { typeKey: string; label: string; icon: string; count: number; callSigns: string[] }
    > = {};

    for (const unit of selectedUnits) {
      const rawType = unit.type || "OTHER";
      const normalizedKey = rawType.toUpperCase().replace(/\s+/g, "_");
      if (!groups[normalizedKey]) {
        let label = formatResourceName(rawType);
        let icon = "🚨";
        if (normalizedKey === "AMBULANCE") {
          label = "Ambulance";
          icon = "🚑";
        } else if (normalizedKey === "FIRE_TRUCK") {
          label = "Fire Truck";
          icon = "🚒";
        } else if (normalizedKey === "RESCUE_TEAM") {
          label = "Rescue Team";
          icon = "🛟";
        } else if (normalizedKey === "MEDICAL_TEAM") {
          label = "Medical Team";
          icon = "🩺";
        }
        groups[normalizedKey] = {
          typeKey: normalizedKey,
          label,
          icon,
          count: 0,
          callSigns: [],
        };
      }
      groups[normalizedKey].count += 1;
      groups[normalizedKey].callSigns.push(unit.call_sign || unit.id);
    }

    return Object.values(groups).sort((a, b) => {
      const indexA = typeOrder.indexOf(a.typeKey);
      const indexB = typeOrder.indexOf(b.typeKey);
      const orderA = indexA === -1 ? 999 : indexA;
      const orderB = indexB === -1 ? 999 : indexB;
      return orderA - orderB;
    });
  }, [selectedUnits]);

  useEffect(() => {
    setShowAllTimeline(false);
  }, [incident?.id]);

  const timelineEvents = useMemo(() => {
    if (!incident?.timeline) return [];
    return [...incident.timeline].sort((a, b) => {
      const timeDiff = new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime();
      return timeDiff;
    });
  }, [incident?.timeline]);

  const visibleTimelineEvents = useMemo(() => {
    if (showAllTimeline) return timelineEvents;
    return timelineEvents.slice(0, 10);
  }, [timelineEvents, showAllTimeline]);

  // Focus trap only within the confirmation sub-dialog (not the whole panel)
  useEffect(() => {
    if (!pendingAction) return;
    const handleTabTrap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const targetContainer = panelRef.current?.querySelector('[data-confirmation-card="true"]') as HTMLElement | null;
      if (!targetContainer) return;
      const focusable = targetContainer.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const firstEl = focusable[0];
      const lastEl = focusable[focusable.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === firstEl) { event.preventDefault(); lastEl.focus(); }
      } else {
        if (document.activeElement === lastEl) { event.preventDefault(); firstEl.focus(); }
      }
    };
    window.addEventListener("keydown", handleTabTrap);
    return () => window.removeEventListener("keydown", handleTabTrap);
  }, [pendingAction]);

  // A successful save returns a new version. Rehydrate the form from that saved
  // server state (and also when a different incident is opened) rather than
  // carrying values from a previous detail view.
  useEffect(() => {
    setPeopleCount(
      incident?.people_count === null || incident?.people_count === undefined
        ? ""
        : String(incident.people_count),
    );
    setHazards(incident?.hazard_types.join(", ") || "");
    setRiskFlags(incident?.risk_flags.join(", ") || "");
    setUrgency(incident?.urgency || "");
    setOverrideLevel(incident?.priority_override_level || "");
    setOverrideReason(incident?.priority_override_reason || "");
    setResourceCounts(getSavedResourceCounts(incident));
    setResourceCountsTouched(false);
  }, [incident]);

  useEffect(() => {
    if (pendingAction) confirmButtonRef.current?.focus();
  }, [pendingAction]);

  // Escape only dismisses the confirmation sub-dialog (not the panel)
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isLifecycleSubmitting && pendingAction) {
        setPendingAction(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isLifecycleSubmitting, pendingAction]);

  if (!incident) return null;

  const hasResources =
    incident.required_resources &&
    Object.keys(incident.required_resources).length > 0;

  const openAction = (action: LifecycleAction) => {
    setActionNote("");
    setPendingAction(action);
  };

  const confirmAction = async () => {
    if (!pendingAction) return;
    const succeeded = pendingAction === "approve"
      ? await onApprove?.(incident)
      : pendingAction === "reject"
        ? await onReject?.(incident, actionNote.trim())
        : await onResolve?.(incident, actionNote.trim());
    if (succeeded) setPendingAction(null);
  };

  return (
    <div ref={panelRef} className="flex-1 bg-white border border-[#DFE6EF] rounded-2xl flex flex-col overflow-hidden shadow-sm h-full relative" role="region" aria-labelledby="inspector-panel-title">
      <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50/80 border-b border-[#DFE6EF] shrink-0">
        <div className="flex items-center gap-3" id="inspector-panel-title">
          <span className="font-mono text-xs font-bold text-[#245BD7] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md inline-block whitespace-nowrap tracking-wide">{incident.code}</span>
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide whitespace-nowrap ${getStatusBadgeClasses(incident.status)}`}>
            {incident.status === "ANALYZING" && <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />}
            {incident.status}
          </span>
        </div>
        <button
          type="button"
          className="bg-transparent border-0 text-slate-400 hover:text-[#172B45] hover:bg-slate-100 p-1 rounded-lg text-sm cursor-pointer transition-colors"
          onClick={onClose}
          aria-label="Clear selection"
        >
          ✕
        </button>
      </div>

      <div className="p-5 flex flex-col gap-4 overflow-y-auto flex-1 min-h-0 bg-white">
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900 flex items-start gap-2.5 leading-relaxed">
          <span className="text-base shrink-0">🛡️</span>
          <div>
            <strong>Advisory Notice:</strong> All AI triage data, hazard classifications, and recommended units are advisory. Authority review is mandatory prior to dispatch.
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-[#DFE6EF]">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Priority</span>
            <span className="text-xs font-semibold text-[#172B45]">
              {incident.effective_priority_level || "Pending"}
              {incident.priority_score !== null && incident.priority_score !== undefined
                ? ` · ${incident.priority_score}/100`
                : ""}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Urgency</span>
            <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold tracking-wider uppercase whitespace-nowrap self-start ${getUrgencyBadgeClasses(incident.urgency)}`}>
              {incident.urgency || "Unspecified"}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Reported</span>
            <span
              className="text-xs font-semibold text-[#172B45]"
              title={formatExactDateTime(incident.created_at, true)}
            >
              {formatIncidentTimestamp(incident.created_at)}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">People Affected</span>
            <span className="text-xs font-semibold text-[#172B45]">
              {incident.people_count !== null ? `${incident.people_count} reported` : "Unknown / Unspecified"}
            </span>
          </div>

          <div className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Analysis Status</span>
            <span className="text-xs font-semibold text-[#172B45]">
              {incident.needs_manual_review
                ? `Manual review required (${incident.analysis_attempts} attempts)`
                : incident.status === "ANALYZING"
                ? "AI engine processing..."
                : "Completed"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Location</div>
          <div className="bg-slate-50/90 border border-[#DFE6EF] rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#172B45]">
                <MapPinIcon size={16} className="text-red-500 shrink-0" />
                <span className="truncate">{incident.location_text || "No landmark text provided"}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono pl-6">
                <span>{incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}</span>
              </div>
            </div>

            <a
              href={`https://www.openstreetmap.org/?mlat=${incident.latitude}&mlon=${incident.longitude}#map=16/${incident.latitude}/${incident.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 active:bg-blue-200 border border-blue-200 hover:border-blue-300 text-blue-700 hover:text-blue-800 text-xs font-semibold shadow-xs hover:shadow transition-all group cursor-pointer shrink-0 self-start sm:self-auto"
              title="Open coordinates in OpenStreetMap (new window)"
            >
              <MapIcon size={15} className="text-blue-600 group-hover:scale-110 transition-transform" />
              <span>Open in OpenStreetMap</span>
              <ExternalLinkIcon size={13} className="text-blue-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Triage Review & Authority Override</div>
          {validationError && <p className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md self-start m-0">⚠️ {validationError}</p>}
          {incident.status === "ANALYZING" ? (
            <span className="text-xs text-slate-400 italic">Editing is disabled while AI analysis is running.</span>
          ) : (
            <div className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-3.5 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-people-count" className="text-xs font-bold uppercase tracking-wider text-[#172B45] flex items-center justify-between gap-2">
                    <span>People affected</span>
                    <span className="text-[11px] font-normal text-slate-400 normal-case tracking-normal">(leave blank for unknown)</span>
                  </label>
                  <input
                    id="triage-people-count"
                    aria-label="People affected"
                    className="w-full bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs sm:text-sm px-3 py-1.5 outline-none shadow-sm hover:not-disabled:border-slate-300 focus:border-[#245BD7] focus:ring-2 focus:ring-[#245BD7]/15 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                    type="number"
                    min="0"
                    placeholder="e.g. 5 (leave blank if unknown)"
                    value={peopleCount}
                    onChange={(event) => setPeopleCount(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-urgency" className="text-xs font-bold uppercase tracking-wider text-[#172B45]">
                    <span>Urgency level</span>
                  </label>
                  <select
                    id="triage-urgency"
                    aria-label="Urgency"
                    className="w-full bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs sm:text-sm px-3 py-1.5 outline-none shadow-sm hover:not-disabled:border-slate-300 focus:border-[#245BD7] focus:ring-2 focus:ring-[#245BD7]/15 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all cursor-pointer"
                    value={urgency}
                    onChange={(event) => setUrgency(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  >
                    <option value="">Unspecified</option>
                    {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((value) => (
                      <option value={value} key={value}>{value}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-hazards" className="text-xs font-bold uppercase tracking-wider text-[#172B45] flex items-center justify-between gap-2">
                    <span>Hazards</span>
                    <span className="text-[11px] font-normal text-slate-400 normal-case tracking-normal">(comma-separated)</span>
                  </label>
                  <input
                    id="triage-hazards"
                    aria-label="Hazards"
                    className="w-full bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs sm:text-sm px-3 py-1.5 outline-none shadow-sm hover:not-disabled:border-slate-300 focus:border-[#245BD7] focus:ring-2 focus:ring-[#245BD7]/15 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                    placeholder="e.g. FIRE, FLOOD, LANDSLIDE"
                    value={hazards}
                    onChange={(event) => setHazards(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-risk-flags" className="text-xs font-bold uppercase tracking-wider text-[#172B45] flex items-center justify-between gap-2">
                    <span>Risk flags</span>
                    <span className="text-[11px] font-normal text-slate-400 normal-case tracking-normal">(comma-separated)</span>
                  </label>
                  <input
                    id="triage-risk-flags"
                    aria-label="Risk flags"
                    className="w-full bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs sm:text-sm px-3 py-1.5 outline-none shadow-sm hover:not-disabled:border-slate-300 focus:border-[#245BD7] focus:ring-2 focus:ring-[#245BD7]/15 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                    placeholder="e.g. TRAPPED_PEOPLE, FIRE_SPREADING"
                    value={riskFlags}
                    onChange={(event) => setRiskFlags(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-priority-override" className="text-xs font-bold uppercase tracking-wider text-[#172B45]">
                    <span>Priority override</span>
                  </label>
                  <select
                    id="triage-priority-override"
                    aria-label="Priority override"
                    className="w-full bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs sm:text-sm px-3 py-1.5 outline-none shadow-sm hover:not-disabled:border-slate-300 focus:border-[#245BD7] focus:ring-2 focus:ring-[#245BD7]/15 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all cursor-pointer"
                    value={overrideLevel}
                    onChange={(event) => setOverrideLevel(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  >
                    <option value="">No override</option>
                    {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((value) => (
                      <option value={value} key={value}>{value}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-override-reason" className="text-xs font-bold uppercase tracking-wider text-[#172B45] flex items-center justify-between gap-2">
                    <span>Override reason</span>
                    <span className="text-[11px] font-normal text-slate-400 normal-case tracking-normal">(justification)</span>
                  </label>
                  <input
                    id="triage-override-reason"
                    aria-label="Override reason"
                    className="w-full bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs sm:text-sm px-3 py-1.5 outline-none shadow-sm hover:not-disabled:border-slate-300 focus:border-[#245BD7] focus:ring-2 focus:ring-[#245BD7]/15 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                    placeholder="Enter justification for manual changes..."
                    value={overrideReason}
                    onChange={(event) => setOverrideReason(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="col-span-full flex flex-col gap-2 mt-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#172B45] flex items-center justify-between">
                    <span>Required response units</span>
                    <span className="text-[11px] font-normal text-slate-400 normal-case tracking-normal">(target dispatch count 0-10)</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {RESOURCE_TYPES.map((resource) => (
                      <div key={resource} className="bg-white border border-[#DFE6EF] rounded-xl p-2.5 flex flex-col gap-1.5 shadow-sm focus-within:border-[#245BD7] focus-within:ring-2 focus-within:ring-[#245BD7]/15 transition-all">
                        <label htmlFor={`resource-${resource}`} className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          {formatResourceName(resource)}
                        </label>
                        <input
                          id={`resource-${resource}`}
                          aria-label={formatResourceName(resource)}
                          className="w-full bg-slate-50 border border-[#DFE6EF] rounded-lg text-[#245BD7] text-base font-bold text-center py-1 px-2 outline-none focus:border-[#245BD7] focus:bg-white focus:ring-2 focus:ring-[#245BD7]/20 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all font-mono"
                          type="number"
                          min="0"
                          max="10"
                          value={resourceCounts[resource]}
                          onChange={(event) => {
                            setResourceCountsTouched(true);
                            setResourceCounts((previous) => ({
                              ...previous,
                              [resource]: Number(event.target.value),
                            }));
                          }}
                          disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Hazards Identified</div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {incident.hazard_types && incident.hazard_types.length > 0 ? (
              incident.hazard_types.map((h) => {
                const info = getHazardInfo(h);
                return (
                  <span key={h} className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                    <span>{info.icon}</span>
                    <span>{info.label}</span>
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-slate-400 italic">No hazards detected or awaiting analysis.</span>
            )}
          </div>
        </div>

        {incident.activeRecommendation && (
          <div className="flex flex-col gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Recommended plan</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(incident.activeRecommendation.requested).map(([resource, count]) => (
                <div key={resource} className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-xs text-[#172B45] font-semibold">{formatResourceName(resource)}</span>
                  <span className="text-base font-extrabold text-[#245BD7] font-mono">{count}</span>
                </div>
              ))}
            </div>
            {incident.activeRecommendation.selected_units.length > 0 ? (
              <ul className="text-xs text-slate-600 space-y-1 my-1 pl-4">
                {incident.activeRecommendation.selected_units.map((unit) => (
                  <li key={unit.id}>
                    <strong className="text-[#172B45] font-semibold">{unit.call_sign}</strong> ({formatResourceName(unit.type)}) — {unit.distance_km} km, ETA {unit.eta_minutes} min (estimated straight-line)
                  </li>
                ))}
              </ul>
            ) : <span className="text-xs text-slate-400 italic">No units selected.</span>}
            <p className="text-xs text-slate-600 my-0.5">{incident.activeRecommendation.hospital ? `Hospital: ${incident.activeRecommendation.hospital.name} (${incident.activeRecommendation.hospital.distance_km} km)` : "No hospital recommendation."}</p>
            {incident.activeRecommendation.warnings.map((warning) => <p key={warning} className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md self-start my-0.5">⚠️ {warning}</p>)}
            <div className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-3 text-xs sm:text-sm text-[#172B45] leading-relaxed whitespace-pre-wrap break-words">{incident.activeRecommendation.rationale}</div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Emergency Description</div>
          <div className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-3 text-xs sm:text-sm text-[#172B45] leading-relaxed whitespace-pre-wrap break-words">
            {incident.description || incident.summary || "No description provided."}
          </div>
        </div>

        {incident.summary && incident.description && incident.summary !== incident.description && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">AI Situation Summary</div>
            <div className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-3 text-xs sm:text-sm text-[#172B45] leading-relaxed whitespace-pre-wrap break-words">
              {incident.summary}
            </div>
          </div>
        )}

        {incident.risk_flags && incident.risk_flags.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Risk Flags</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {incident.risk_flags.map((flag) => (
                <span key={flag} className="inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                  ⚠️ {flag.replace(/_/g, " ")}
                </span>
              ))}
            </div>
          </div>
        )}

        {incident.reject_reason && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Authority decision</div>
            <div className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-3 text-xs sm:text-sm text-[#172B45] leading-relaxed whitespace-pre-wrap break-words">Not confirmed: {incident.reject_reason}</div>
          </div>
        )}

        {incident.resolution_note && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Resolution note</div>
            <div className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-3 text-xs sm:text-sm text-[#172B45] leading-relaxed whitespace-pre-wrap break-words">Resolved: {incident.resolution_note}</div>
          </div>
        )}

        {incident.assigned_resources && incident.assigned_resources.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Assigned Resources</div>
            <ul className="list-none p-0 m-0 flex flex-col gap-1.5" aria-label="Assigned units" id="assigned-units-list">
              {incident.assigned_resources.map((res) => (
                <li key={`${res.id}-${res.status}`} className="bg-blue-50 border border-blue-200 border-l-4 border-l-[#245BD7] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#172B45] flex items-center gap-2">
                  <strong>{res.call_sign}</strong> — {formatResourceName(res.type)}
                  {res.status === "RELEASED" && (
                    <span className="text-xs text-slate-400 italic"> (Released)</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {timelineEvents.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Activity timeline</div>
              {timelineEvents.length > 10 && (
                <span className="text-xs text-slate-500">
                  {showAllTimeline
                    ? `Showing all ${timelineEvents.length}`
                    : `Showing 10 of ${timelineEvents.length}`}
                </span>
              )}
            </div>
            <ol className="list-none p-0 m-0 flex flex-col gap-2">
              {visibleTimelineEvents.map((event, index) => (
                <li key={`${event.occurred_at}-${event.action}-${index}`} className="bg-slate-50/80 border-l-4 border-l-[#245BD7] rounded-lg p-3 text-xs text-[#172B45] flex flex-col gap-1">
                  <div className="flex justify-between gap-3">
                    <strong>{readableAction(event.action)}</strong>
                    <span className="text-xs text-slate-400 capitalize">{event.actor_type.replace(/_/g, " ").toLowerCase()}</span>
                  </div>
                  <time title={formatExactDateTime(event.occurred_at, true)} className="text-[11px] text-slate-400">
                    {formatIncidentTimestamp(event.occurred_at)}
                  </time>
                  {timelineDetail(event.action, event.details) && (
                    <p className="m-0 mt-0.5">{timelineDetail(event.action, event.details)}</p>
                  )}
                  {event.action === "INCIDENT_REJECTED" && incident.reject_reason && (
                    <p className="mt-1.5 p-2 bg-slate-100 rounded border-l-2 border-l-slate-400 text-xs text-[#172B45] m-0">
                      <strong>Reason:</strong> "{incident.reject_reason}"
                    </p>
                  )}
                  {event.action === "INCIDENT_RESOLVED" && incident.resolution_note && (
                    <p className="mt-1.5 p-2 bg-slate-100 rounded border-l-2 border-l-slate-400 text-xs text-[#172B45] m-0">
                      <strong>Resolution note:</strong> "{incident.resolution_note}"
                    </p>
                  )}
                </li>
              ))}
            </ol>
            {timelineEvents.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllTimeline((prev) => !prev)}
                className="self-start mt-1 bg-white border border-[#DFE6EF] text-[#245BD7] text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 shadow-sm hover:bg-blue-50 hover:border-blue-200 transition-colors"
                aria-expanded={showAllTimeline}
              >
                {showAllTimeline
                  ? "↑ Show last 10"
                  : `↓ Show all (${timelineEvents.length} activities)`}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Recommended Units</div>
          {hasResources ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(incident.required_resources).map(([resKey, count]) => (
                <div key={resKey} className="bg-slate-50/80 border border-[#DFE6EF] rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-xs text-[#172B45] font-semibold">{formatResourceName(resKey)}</span>
                  <span className="text-base font-extrabold text-[#245BD7] font-mono">{count}</span>
                </div>
              ))}
            </div>
          ) : (
            <span className="text-xs text-slate-400 italic">No units recommended yet.</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end flex-wrap gap-2.5 px-5 py-3.5 bg-slate-50/80 border-t border-[#DFE6EF] shrink-0">
        {incident.needs_manual_review && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 text-red-600 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold cursor-pointer hover:bg-red-100 hover:text-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            onClick={() => void onRetry(incident)}
            disabled={isRetrying}
          >
            {isRetrying ? "Scheduling..." : "🔄 Retry AI Analysis"}
          </button>
        )}
        {incident.status === "PENDING_REVIEW" && (
          <>
            <button
              type="button"
              className="bg-blue-50 border border-blue-200 text-[#245BD7] rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer hover:bg-blue-100 hover:text-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              onClick={() => void onSaveTriage(incident, {
                people_count: peopleCount === "" ? null : Number(peopleCount),
                hazard_types: hazards.split(",").map((value) => value.trim()).filter(Boolean),
                urgency: urgency || null,
                risk_flags: riskFlags.split(",").map((value) => value.trim()).filter(Boolean),
                ...(resourceCountsTouched || hasSavedResourceCounts(incident)
                  ? { required_resources: resourceCounts }
                  : {}),
                priority_override_level: overrideLevel || null,
                priority_override_reason: overrideReason || null,
              })}
              disabled={isSaving || isLifecycleSubmitting}
            >
              {isSaving ? "Saving..." : "Save triage changes"}
            </button>
            <button
              type="button"
              className="bg-red-50 text-red-600 border border-red-200 text-xs sm:text-sm font-bold px-3.5 py-2 rounded-lg cursor-pointer hover:bg-red-100 hover:text-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              onClick={() => openAction("reject")}
              disabled={isSaving || isLifecycleSubmitting || !onReject}
            >
              Reject
            </button>
            <button
              type="button"
              className="bg-[#245BD7] text-white border border-blue-700 text-xs sm:text-sm font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-[#1D4FC0] transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
              onClick={() => openAction("approve")}
              disabled={isSaving || isLifecycleSubmitting || !onApprove || !incident.activeRecommendation}
              title={!incident.activeRecommendation ? "Refresh this incident before approving; no active recommendation is available." : undefined}
            >
              Approve & Dispatch
            </button>
          </>
        )}
        {incident.status === "DISPATCHED" && (
          <button
            type="button"
            className="bg-[#245BD7] text-white border border-blue-700 text-xs sm:text-sm font-bold px-4 py-2 rounded-lg cursor-pointer hover:bg-[#1D4FC0] transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            onClick={() => openAction("resolve")}
            disabled={isLifecycleSubmitting || !onResolve}
          >
            Resolve incident
          </button>
        )}
        <button
          type="button"
          className="bg-white border border-[#DFE6EF] text-[#172B45] text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          onClick={onClose}
        >
          Clear selection
        </button>
      </div>

      {pendingAction && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="lifecycle-confirmation-title">
          <div data-confirmation-card="true" className="w-full max-w-lg bg-white border border-[#DFE6EF] rounded-2xl p-5 shadow-2xl flex flex-col gap-3">
            <h2 id="lifecycle-confirmation-title" className="m-0 text-base sm:text-lg font-bold text-[#172B45]">
              {pendingAction === "approve" ? "Approve and dispatch?" : pendingAction === "reject" ? "Reject incident?" : "Resolve incident?"}
            </h2>
            {pendingAction === "approve" ? (
              <div className="text-xs sm:text-sm text-slate-600 leading-relaxed space-y-3">
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <strong className="text-[#172B45] font-bold text-sm">{incident.code}</strong>
                    <span className="text-slate-300">·</span>
                    <span className="text-xs text-slate-600 font-medium">
                      {incident.hazard_types.map((hazard) => getHazardInfo(hazard).label).join(", ") || "Unclassified"}
                    </span>
                  </div>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${getUrgencyBadgeClasses(incident.effective_priority_level)}`}>
                    {incident.effective_priority_level || "Unprioritized"}
                  </span>
                </div>

                <div className="bg-slate-50 border border-[#DFE6EF] rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Units to dispatch
                    </span>
                    <span className="text-xs font-bold text-[#245BD7] bg-white border border-[#DFE6EF] px-2.5 py-0.5 rounded-full shadow-xs">
                      {selectedUnits.length} {selectedUnits.length === 1 ? "unit" : "units"} total
                    </span>
                  </div>

                  {groupedSelectedUnits.length > 0 ? (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {groupedSelectedUnits.map(({ typeKey, label, count, icon }) => (
                          <div
                            key={typeKey}
                            className="inline-flex items-center gap-1.5 bg-white border border-[#DFE6EF] rounded-lg px-2.5 py-1.5 shadow-xs"
                          >
                            <span aria-hidden="true" className="text-sm">{icon}</span>
                            <span className="text-xs font-semibold text-[#172B45]">
                              <strong className="text-[#245BD7] font-extrabold text-sm mr-1">{count}</strong>
                              {count === 1 ? label : label.endsWith("s") ? label : `${label}s`}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-200/70 text-xs">
                        {groupedSelectedUnits.map(({ typeKey, label, count, callSigns }) => (
                          <div key={typeKey} className="flex flex-wrap items-baseline gap-1 text-slate-600">
                            <span className="font-semibold text-[#172B45]">
                              {count} {count === 1 ? label : label.endsWith("s") ? label : `${label}s`}:
                            </span>
                            <span className="font-mono text-slate-700 font-medium">
                              {callSigns.join(", ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400 italic m-0">No units selected</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs text-slate-600">
                  <strong className="text-[#172B45] font-semibold">Hospital:</strong>
                  <span>
                    {incident.activeRecommendation?.hospital?.name || "No hospital selected"}
                    {incident.activeRecommendation?.hospital?.distance_km != null
                      ? ` (${incident.activeRecommendation.hospital.distance_km} km)`
                      : ""}
                  </span>
                </div>

                {incident.activeRecommendation?.warnings && incident.activeRecommendation.warnings.length > 0 && (
                  <div className="space-y-1">
                    {incident.activeRecommendation.warnings.map((warning) => (
                      <div
                        key={warning}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md"
                      >
                        <span aria-hidden="true">⚠️</span>
                        <span>{warning}</span>
                      </div>
                    ))}
                  </div>
                )}

                <p className="m-0 text-xs text-slate-500">
                  Confirming dispatch assigns the selected available units. Verify plan warnings before continuing.
                </p>
              </div>
            ) : (
              <>
                <label htmlFor="lifecycle-note" className="text-xs font-bold uppercase tracking-wider text-[#172B45] flex items-center justify-between gap-2">
                  <span>{pendingAction === "reject" ? "Rejection reason (optional)" : "Resolution note (optional)"}</span>
                  <span className="text-[11px] font-normal text-slate-400 normal-case tracking-normal">{actionNote.length}/{pendingAction === "reject" ? 300 : 500}</span>
                </label>
                <textarea
                  id="lifecycle-note"
                  className="w-full bg-white border border-[#DFE6EF] rounded-lg text-[#172B45] text-xs sm:text-sm p-3 outline-none shadow-sm hover:border-slate-300 focus:border-[#245BD7] focus:ring-2 focus:ring-[#245BD7]/15 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all resize-y"
                  rows={4}
                  maxLength={pendingAction === "reject" ? 300 : 500}
                  value={actionNote}
                  onChange={(event) => setActionNote(event.target.value)}
                  disabled={isLifecycleSubmitting}
                />
              </>
            )}
            {lifecycleError && (
              <div className="p-3 rounded-lg bg-red-50 text-red-600 text-xs border border-red-200 flex items-center justify-between" role="alert">
                <span>{lifecycleError}</span>
                {onRefresh && <button type="button" onClick={() => void onRefresh()} disabled={isLifecycleSubmitting} className="ml-2 text-red-700 underline bg-transparent border-0 cursor-pointer font-medium">Refresh incident</button>}
              </div>
            )}
            <div className="flex justify-end gap-3 mt-2">
              <button
                type="button"
                className="bg-white border border-[#DFE6EF] text-[#172B45] text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                onClick={() => setPendingAction(null)}
                disabled={isLifecycleSubmitting}
              >
                Cancel
              </button>
              <button
                ref={confirmButtonRef}
                type="button"
                className={`${
                  pendingAction === "reject"
                    ? "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 hover:text-red-700"
                    : "bg-[#245BD7] text-white border border-blue-700 hover:bg-[#1D4FC0]"
                } text-xs sm:text-sm font-bold px-4 py-2 rounded-lg cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm`}
                onClick={() => void confirmAction()}
                disabled={isLifecycleSubmitting}
              >
                {isLifecycleSubmitting ? "Submitting..." : pendingAction === "approve" ? "Confirm dispatch" : pendingAction === "reject" ? "Confirm rejection" : "Confirm resolution"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
