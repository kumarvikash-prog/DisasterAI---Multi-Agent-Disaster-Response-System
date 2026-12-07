import { useEffect, useMemo, useRef, useState } from "react";
import { AuditTimelineList } from "../../shared/components/AuditTimelineList";
import { PriorityFactorBars } from "../../shared/components/PriorityFactorBars";
import { computePriority } from "../../shared/domain/priority";
import type { HazardType, RiskFlag, Urgency } from "../../shared/domain/types";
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

  const priorityBreakdown = useMemo(() => {
    if (!incident || incident.priority_score === null || incident.priority_score === undefined) {
      return null;
    }
    const result = computePriority({
      hazards: (incident.hazard_types ?? []) as HazardType[],
      peopleCount: incident.people_count ?? null,
      urgency: (incident.urgency as Urgency | null) ?? null,
      riskFlags: (incident.risk_flags ?? []) as RiskFlag[],
    });
    return {
      score: incident.priority_score,
      level: incident.effective_priority_level || incident.priority_level || result.level,
      parts: result.parts,
    };
  }, [incident]);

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
    <div ref={panelRef} className="flex-1 bg-white border border-[#DCE2EE] rounded-2xl flex flex-col overflow-hidden h-full relative" role="region" aria-labelledby="inspector-panel-title">
      <div className="flex items-center justify-between px-5 py-3.5 bg-[#F6F8FC] border-b border-[#DCE2EE] shrink-0">
        <div className="flex items-center gap-3" id="inspector-panel-title">
          <span className="font-mono text-xs font-semibold text-[#1E2F8F] bg-[#EDF2FD] border border-[#BDD0F6] px-2 py-0.5 rounded-md inline-block whitespace-nowrap tracking-wide">{incident.code}</span>
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide whitespace-nowrap ${getStatusBadgeClasses(incident.status)}`}>
            {incident.status === "ANALYZING" && <span className="w-1.5 h-1.5 rounded-full bg-[#2F49D1]" />}
            {incident.status}
          </span>
        </div>
        <button
          type="button"
          className="bg-transparent border-0 text-[#46526B] hover:text-[#0F1A33] hover:bg-[#EDF1F8] p-1 rounded-lg text-sm cursor-pointer transition-colors"
          onClick={onClose}
          aria-label="Clear selection"
        >
          ✕
        </button>
      </div>

      <div className="p-5 flex flex-col gap-4 overflow-y-auto flex-1 min-h-0 bg-white">

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#F6F8FC] p-3.5 rounded-xl border border-[#DCE2EE]">
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A657C]">Priority</span>
            <span className="text-xs font-semibold text-[#0F1A33] tabular-nums">
              {incident.effective_priority_level || "Pending"}
              {incident.priority_score !== null && incident.priority_score !== undefined
                ? ` · ${incident.priority_score}/100`
                : ""}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A657C]">Urgency</span>
            <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase whitespace-nowrap self-start ${getUrgencyBadgeClasses(incident.urgency)}`}>
              {incident.urgency || "Unspecified"}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A657C]">Reported</span>
            <span
              className="text-xs font-semibold text-[#0F1A33] font-mono tabular-nums"
              title={formatExactDateTime(incident.created_at, true)}
            >
              {formatIncidentTimestamp(incident.created_at)}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A657C]">People Affected</span>
            <span className="text-xs font-semibold text-[#0F1A33] tabular-nums">
              {incident.people_count !== null ? `${incident.people_count} reported` : "Unknown / Unspecified"}
            </span>
          </div>

          <div className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5A657C]">Analysis Status</span>
            <span className="text-xs font-semibold text-[#0F1A33]">
              {incident.needs_manual_review
                ? `Manual review required (${incident.analysis_attempts} attempts)`
                : incident.status === "ANALYZING"
                ? "AI engine processing..."
                : "Completed"}
            </span>
          </div>
        </div>

        {priorityBreakdown && (
          <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-4">
            <PriorityFactorBars
              score={priorityBreakdown.score}
              level={priorityBreakdown.level}
              note="Computed deterministically without the model"
              factors={[
                { label: "Hazard severity", max: 35, points: priorityBreakdown.parts.hazard, color: "#0F1A33" },
                { label: "People affected", max: 30, points: priorityBreakdown.parts.people, color: "#2F49D1" },
                { label: "Urgency", max: 25, points: priorityBreakdown.parts.urgency, color: "#D97706" },
                { label: "Risk flags", max: 10, points: priorityBreakdown.parts.risk, color: "#B42318" },
              ]}
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Location</div>
          <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0F1A33]">
                <MapPinIcon size={16} className="text-[#B42318] shrink-0" />
                <span className="truncate">{incident.location_text || "No landmark text provided"}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[#46526B] font-mono tabular-nums pl-6">
                <span>{incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}</span>
              </div>
            </div>

            <a
              href={`https://www.openstreetmap.org/?mlat=${incident.latitude}&mlon=${incident.longitude}#map=16/${incident.latitude}/${incident.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#EDF2FD] hover:bg-[#E1EAFC] border border-[#BDD0F6] text-[#1E2F8F] text-xs font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
              title="Open coordinates in OpenStreetMap (new window)"
            >
              <MapIcon size={15} className="text-[#2F49D1]" />
              <span>Open in OpenStreetMap</span>
              <ExternalLinkIcon size={13} className="text-[#2F49D1]" />
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Triage Review & Authority Override</div>
          {validationError && <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#B42318] bg-[#FDF2F2] border border-[#F5C2C0] px-2 py-0.5 rounded-md self-start m-0">{validationError}</p>}
          {incident.status === "ANALYZING" ? (
            <span className="text-xs text-[#5A657C] italic">Editing is disabled while AI analysis is running.</span>
          ) : (
            <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3.5 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-people-count" className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33] flex items-center justify-between gap-2">
                    <span>People affected</span>
                    <span className="text-[11px] font-normal text-[#5A657C] normal-case tracking-normal">(leave blank for unknown)</span>
                  </label>
                  <input
                    id="triage-people-count"
                    aria-label="People affected"
                    className="w-full bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] font-mono tabular-nums text-xs sm:text-sm px-3 py-1.5 outline-none focus:border-[#2F49D1] focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:border-[#DCE2EE] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors"
                    type="number"
                    min="0"
                    placeholder="e.g. 5 (leave blank if unknown)"
                    value={peopleCount}
                    onChange={(event) => setPeopleCount(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-urgency" className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33]">
                    <span>Urgency level</span>
                  </label>
                  <select
                    id="triage-urgency"
                    aria-label="Urgency"
                    className="w-full bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs sm:text-sm px-3 py-1.5 outline-none focus:border-[#2F49D1] focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:border-[#DCE2EE] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                  <label htmlFor="triage-hazards" className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33] flex items-center justify-between gap-2">
                    <span>Hazards</span>
                    <span className="text-[11px] font-normal text-[#5A657C] normal-case tracking-normal">(comma-separated)</span>
                  </label>
                  <input
                    id="triage-hazards"
                    aria-label="Hazards"
                    className="w-full bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs sm:text-sm px-3 py-1.5 outline-none focus:border-[#2F49D1] focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:border-[#DCE2EE] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors"
                    placeholder="e.g. FIRE, FLOOD, LANDSLIDE"
                    value={hazards}
                    onChange={(event) => setHazards(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-risk-flags" className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33] flex items-center justify-between gap-2">
                    <span>Risk flags</span>
                    <span className="text-[11px] font-normal text-[#5A657C] normal-case tracking-normal">(comma-separated)</span>
                  </label>
                  <input
                    id="triage-risk-flags"
                    aria-label="Risk flags"
                    className="w-full bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs sm:text-sm px-3 py-1.5 outline-none focus:border-[#2F49D1] focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:border-[#DCE2EE] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors"
                    placeholder="e.g. TRAPPED_PEOPLE, FIRE_SPREADING"
                    value={riskFlags}
                    onChange={(event) => setRiskFlags(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="triage-priority-override" className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33]">
                    <span>Priority override</span>
                  </label>
                  <select
                    id="triage-priority-override"
                    aria-label="Priority override"
                    className="w-full bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs sm:text-sm px-3 py-1.5 outline-none focus:border-[#2F49D1] focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:border-[#DCE2EE] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                  <label htmlFor="triage-override-reason" className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33] flex items-center justify-between gap-2">
                    <span>Override reason</span>
                    <span className="text-[11px] font-normal text-[#5A657C] normal-case tracking-normal">(justification)</span>
                  </label>
                  <input
                    id="triage-override-reason"
                    aria-label="Override reason"
                    className="w-full bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs sm:text-sm px-3 py-1.5 outline-none focus:border-[#2F49D1] focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:border-[#DCE2EE] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors"
                    placeholder="Enter justification for manual changes..."
                    value={overrideReason}
                    onChange={(event) => setOverrideReason(event.target.value)}
                    disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                  />
                </div>

                <div className="col-span-full flex flex-col gap-2 mt-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33] flex items-center justify-between">
                    <span>Required response units</span>
                    <span className="text-[11px] font-normal text-[#5A657C] normal-case tracking-normal">(target dispatch count 0-10)</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {RESOURCE_TYPES.map((resource) => (
                      <div key={resource} className="bg-white border border-[#DCE2EE] rounded-xl p-2.5 flex flex-col gap-1.5 focus-within:border-[#2F49D1] focus-within:ring-2 focus-within:ring-[#E8A33D]/40 transition-colors">
                        <label htmlFor={`resource-${resource}`} className="flex items-center justify-between text-[11px] font-semibold text-[#46526B] uppercase tracking-wider">
                          {formatResourceName(resource)}
                        </label>
                        <input
                          id={`resource-${resource}`}
                          aria-label={formatResourceName(resource)}
                          className="w-full bg-[#F6F8FC] border border-[#DCE2EE] rounded-lg text-[#1E2F8F] text-base font-semibold text-center py-1 px-2 outline-none focus:border-[#2F49D1] focus:bg-white focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors font-mono tabular-nums"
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
          <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Hazards Identified</div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {incident.hazard_types && incident.hazard_types.length > 0 ? (
              incident.hazard_types.map((h) => {
                const info = getHazardInfo(h);
                return (
                  <span key={h} className="inline-flex items-center gap-1 text-xs font-medium text-[#0F1A33] bg-[#F1F4FA] border border-[#DCE2EE] px-2 py-0.5 rounded-md">
                    <span>{info.icon}</span>
                    <span>{info.label}</span>
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-[#5A657C] italic">No hazards detected or awaiting analysis.</span>
            )}
          </div>
        </div>

        {incident.activeRecommendation && (
          <div className="flex flex-col gap-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Recommended plan</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(incident.activeRecommendation.requested).map(([resource, count]) => (
                <div key={resource} className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-xs text-[#0F1A33] font-semibold">{formatResourceName(resource)}</span>
                  <span className="text-base font-semibold text-[#2F49D1] font-mono tabular-nums">{count}</span>
                </div>
              ))}
            </div>
            {incident.activeRecommendation.selected_units.length > 0 ? (
              <ul className="text-xs text-[#46526B] space-y-1 my-1 pl-4">
                {incident.activeRecommendation.selected_units.map((unit) => (
                  <li key={unit.id}>
                    <strong className="text-[#0F1A33] font-semibold font-mono">{unit.call_sign}</strong> ({formatResourceName(unit.type)}) — {unit.distance_km} km, ETA {unit.eta_minutes} min (estimated straight-line)
                  </li>
                ))}
              </ul>
            ) : <span className="text-xs text-[#5A657C] italic">No units selected.</span>}
            <p className="text-xs text-[#46526B] my-0.5">{incident.activeRecommendation.hospital ? `Hospital: ${incident.activeRecommendation.hospital.name} (${incident.activeRecommendation.hospital.distance_km} km)` : "No hospital recommendation."}</p>
            {incident.activeRecommendation.warnings.map((warning) => <p key={warning} className="inline-flex items-center gap-1 text-xs font-semibold text-[#B42318] bg-[#FDF2F2] border border-[#F5C2C0] px-2 py-0.5 rounded-md self-start my-0.5">{warning}</p>)}
            <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3 text-xs sm:text-sm text-[#0F1A33] leading-relaxed whitespace-pre-wrap break-words">{incident.activeRecommendation.rationale}</div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Emergency Description</div>
          <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3 text-xs sm:text-sm text-[#0F1A33] leading-relaxed whitespace-pre-wrap break-words">
            {incident.description || incident.summary || "No description provided."}
          </div>
        </div>

        {incident.summary && incident.description && incident.summary !== incident.description && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">AI Situation Summary</div>
            <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3 text-xs sm:text-sm text-[#0F1A33] leading-relaxed whitespace-pre-wrap break-words">
              {incident.summary}
            </div>
          </div>
        )}

        {incident.risk_flags && incident.risk_flags.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Risk Flags</div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {incident.risk_flags.map((flag) => (
                <span key={flag} className="inline-flex items-center gap-1 text-xs font-semibold text-[#B42318] bg-[#FDF2F2] border border-[#F5C2C0] px-2 py-0.5 rounded-md">
                  {flag.replace(/_/g, " ")}
                </span>
              ))}
            </div>
          </div>
        )}

        {incident.reject_reason && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Authority decision</div>
            <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3 text-xs sm:text-sm text-[#0F1A33] leading-relaxed whitespace-pre-wrap break-words">Not confirmed: {incident.reject_reason}</div>
          </div>
        )}

        {incident.resolution_note && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Resolution note</div>
            <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3 text-xs sm:text-sm text-[#0F1A33] leading-relaxed whitespace-pre-wrap break-words">Resolved: {incident.resolution_note}</div>
          </div>
        )}

        {incident.assigned_resources && incident.assigned_resources.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Assigned Resources</div>
            <ul className="list-none p-0 m-0 flex flex-col gap-1.5" aria-label="Assigned units" id="assigned-units-list">
              {incident.assigned_resources.map((res) => (
                <li key={`${res.id}-${res.status}`} className="bg-[#EDF2FD] border border-[#BDD0F6] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#0F1A33] flex items-center gap-2">
                  <strong className="font-mono">{res.call_sign}</strong> — {formatResourceName(res.type)}
                  {res.status === "RELEASED" && (
                    <span className="text-xs text-[#5A657C] italic"> (Released)</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {timelineEvents.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Activity timeline</div>
              {timelineEvents.length > 10 && (
                <span className="text-xs text-[#46526B] tabular-nums">
                  {showAllTimeline
                    ? `Showing all ${timelineEvents.length}`
                    : `Showing 10 of ${timelineEvents.length}`}
                </span>
              )}
            </div>
            <AuditTimelineList
              title=""
              entries={visibleTimelineEvents.map((event, index) => {
                const detail = timelineDetail(event.action, event.details);
                const actorLabel = event.actor_type.replace(/_/g, " ").toLowerCase();
                let quoteLabel: string | undefined;
                let quoteText: string | undefined;
                if (event.action === "INCIDENT_REJECTED" && incident.reject_reason) {
                  quoteLabel = "Reason";
                  quoteText = incident.reject_reason;
                } else if (event.action === "INCIDENT_RESOLVED" && incident.resolution_note) {
                  quoteLabel = "Resolution note";
                  quoteText = incident.resolution_note;
                }
                return {
                  id: `${event.occurred_at}-${event.action}-${index}`,
                  time: formatIncidentTimestamp(event.occurred_at),
                  titleAttr: formatExactDateTime(event.occurred_at, true),
                  actor: actorLabel,
                  text: detail ? `${readableAction(event.action)} — ${detail}` : readableAction(event.action),
                  quoteLabel,
                  quoteText,
                };
              })}
            />
            {timelineEvents.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllTimeline((prev) => !prev)}
                className="self-start mt-1 bg-white border border-[#DCE2EE] text-[#1E2F8F] text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 hover:bg-[#EDF2FD] transition-colors"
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
          <div className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">Recommended Units</div>
          {hasResources ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(incident.required_resources).map(([resKey, count]) => (
                <div key={resKey} className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-xs text-[#0F1A33] font-semibold">{formatResourceName(resKey)}</span>
                  <span className="text-base font-semibold text-[#2F49D1] font-mono tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          ) : (
            <span className="text-xs text-[#5A657C] italic">No units recommended yet.</span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end flex-wrap gap-2.5 px-5 py-3.5 bg-[#F6F8FC] border-t border-[#DCE2EE] shrink-0">
        {incident.needs_manual_review && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 bg-[#FDF2F2] border border-[#F5C2C0] text-[#B42318] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold cursor-pointer hover:bg-[#FCE8E6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => void onRetry(incident)}
            disabled={isRetrying}
          >
            {isRetrying ? "Scheduling..." : "Retry AI Analysis"}
          </button>
        )}
        {incident.status === "PENDING_REVIEW" && (
          <>
            <button
              type="button"
              className="bg-[#EDF2FD] border border-[#BDD0F6] text-[#1E2F8F] rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer hover:bg-[#E1EAFC] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
              className="bg-[#FDF2F2] text-[#B42318] border border-[#F5C2C0] text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-lg cursor-pointer hover:bg-[#FCE8E6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={() => openAction("reject")}
              disabled={isSaving || isLifecycleSubmitting || !onReject}
            >
              Reject
            </button>
            <button
              type="button"
              className="bg-[#0F1A33] text-white border border-[#0F1A33] text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer hover:bg-[#1E2F8F] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
            className="bg-[#0F1A33] text-white border border-[#0F1A33] text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer hover:bg-[#1E2F8F] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={() => openAction("resolve")}
            disabled={isLifecycleSubmitting || !onResolve}
          >
            Resolve incident
          </button>
        )}
        <button
          type="button"
          className="bg-white border border-[#DCE2EE] text-[#0F1A33] text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer hover:bg-[#F6F8FC] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={onClose}
        >
          Clear selection
        </button>
      </div>

      {pendingAction && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#0F1A33]/50 backdrop-blur-sm" role="alertdialog" aria-modal="true" aria-labelledby="lifecycle-confirmation-title">
          <div data-confirmation-card="true" className="w-full max-w-lg bg-white border border-[#DCE2EE] rounded-2xl p-5 shadow-2xl flex flex-col gap-3">
            <h2 id="lifecycle-confirmation-title" className="m-0 text-base sm:text-lg font-semibold text-[#0F1A33]">
              {pendingAction === "approve" ? "Approve and dispatch?" : pendingAction === "reject" ? "Reject incident?" : "Resolve incident?"}
            </h2>
            {pendingAction === "approve" ? (
              <div className="text-xs sm:text-sm text-[#46526B] leading-relaxed space-y-3">
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#E6EAF3]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <strong className="text-[#0F1A33] font-semibold font-mono text-sm">{incident.code}</strong>
                    <span className="text-[#C9D1E2]">·</span>
                    <span className="text-xs text-[#46526B] font-medium">
                      {incident.hazard_types.map((hazard) => getHazardInfo(hazard).label).join(", ") || "Unclassified"}
                    </span>
                  </div>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${getUrgencyBadgeClasses(incident.effective_priority_level)}`}>
                    {incident.effective_priority_level || "Unprioritized"}
                  </span>
                </div>

                <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">
                      Units to dispatch
                    </span>
                    <span className="text-xs font-semibold text-[#1E2F8F] bg-white border border-[#DCE2EE] px-2.5 py-0.5 rounded-full tabular-nums">
                      {selectedUnits.length} {selectedUnits.length === 1 ? "unit" : "units"} total
                    </span>
                  </div>

                  {groupedSelectedUnits.length > 0 ? (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {groupedSelectedUnits.map(({ typeKey, label, count, icon }) => (
                          <div
                            key={typeKey}
                            className="inline-flex items-center gap-1.5 bg-white border border-[#DCE2EE] rounded-lg px-2.5 py-1.5"
                          >
                            <span aria-hidden="true" className="text-sm">{icon}</span>
                            <span className="text-xs font-semibold text-[#0F1A33]">
                              <strong className="text-[#2F49D1] font-mono text-sm mr-1 tabular-nums">{count}</strong>
                              {count === 1 ? label : label.endsWith("s") ? label : `${label}s`}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-[#DCE2EE] text-xs">
                        {groupedSelectedUnits.map(({ typeKey, label, count, callSigns }) => (
                          <div key={typeKey} className="flex flex-wrap items-baseline gap-1 text-[#46526B]">
                            <span className="font-semibold text-[#0F1A33]">
                              {count} {count === 1 ? label : label.endsWith("s") ? label : `${label}s`}:
                            </span>
                            <span className="font-mono text-[#33405C] font-medium">
                              {callSigns.join(", ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[#5A657C] italic m-0">No units selected</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs text-[#46526B]">
                  <strong className="text-[#0F1A33] font-semibold">Hospital:</strong>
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
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#8F530B] bg-[#FFF8EB] border border-[#F1D4A5] px-2 py-0.5 rounded-md"
                      >
                        <span>{warning}</span>
                      </div>
                    ))}
                  </div>
                )}

                <p className="m-0 text-xs text-[#46526B]">
                  Confirming dispatch assigns the selected available units. Verify plan warnings before continuing.
                </p>
              </div>
            ) : (
              <>
                <label htmlFor="lifecycle-note" className="text-xs font-semibold uppercase tracking-wider text-[#0F1A33] flex items-center justify-between gap-2">
                  <span>{pendingAction === "reject" ? "Rejection reason (optional)" : "Resolution note (optional)"}</span>
                  <span className="text-[11px] font-normal text-[#5A657C] normal-case tracking-normal font-mono tabular-nums">{actionNote.length}/{pendingAction === "reject" ? 300 : 500}</span>
                </label>
                <textarea
                  id="lifecycle-note"
                  className="w-full bg-white border border-[#DCE2EE] rounded-lg text-[#0F1A33] text-xs sm:text-sm p-3 outline-none focus:border-[#2F49D1] focus:ring-2 focus:ring-[#E8A33D]/40 disabled:bg-[#EFF3FA] disabled:border-[#DCE2EE] disabled:text-[#7A869D] disabled:cursor-not-allowed transition-colors resize-y"
                  rows={4}
                  maxLength={pendingAction === "reject" ? 300 : 500}
                  value={actionNote}
                  onChange={(event) => setActionNote(event.target.value)}
                  disabled={isLifecycleSubmitting}
                />
              </>
            )}
            {lifecycleError && (
              <div className="p-3 rounded-lg bg-[#FDF2F2] text-[#B42318] text-xs border border-[#F5C2C0] flex items-center justify-between" role="alert">
                <span>{lifecycleError}</span>
                {onRefresh && <button type="button" onClick={() => void onRefresh()} disabled={isLifecycleSubmitting} className="ml-2 text-[#B42318] underline bg-transparent border-0 cursor-pointer font-medium">Refresh incident</button>}
              </div>
            )}
            <div className="flex justify-end gap-3 mt-2">
              <button
                type="button"
                className="bg-white border border-[#DCE2EE] text-[#0F1A33] text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer hover:bg-[#F6F8FC] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
                    ? "bg-[#FDF2F2] text-[#B42318] border border-[#F5C2C0] hover:bg-[#FCE8E6]"
                    : "bg-[#0F1A33] text-white border border-[#0F1A33] hover:bg-[#1E2F8F]"
                } text-xs sm:text-sm font-semibold px-4 py-2 rounded-lg cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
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
