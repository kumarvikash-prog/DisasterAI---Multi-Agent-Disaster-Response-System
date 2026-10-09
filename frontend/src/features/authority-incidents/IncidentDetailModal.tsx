import { useEffect, useMemo, useRef, useState } from "react";
import type { AuthorityIncident, TriageUpdatePayload } from "./types";
import {
  formatExactDateTime,
  formatIncidentTimestamp,
  formatResourceName,
  getHazardInfo,
} from "./utils";
import styles from "./incident-queue.module.css";

const RESOURCE_TYPES = ["ambulance", "fire_truck", "rescue_team", "medical_team"] as const;

type ResourceType = (typeof RESOURCE_TYPES)[number];
type ResourceCounts = Record<ResourceType, number>;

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
  const modalCardRef = useRef<HTMLDivElement>(null);
  const triggerElementRef = useRef<HTMLElement | null>(null);

  const timelineEvents = useMemo(() => {
    if (!incident?.timeline) return [];
    return [...incident.timeline].sort((a, b) => {
      const timeDiff = new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime();
      return timeDiff;
    });
  }, [incident?.timeline]);

  // Capture trigger element on mount and restore focus on unmount
  useEffect(() => {
    triggerElementRef.current = document.activeElement as HTMLElement | null;
    const closeBtn = modalCardRef.current?.querySelector<HTMLElement>(`.${styles.closeBtn}`);
    closeBtn?.focus();

    return () => {
      triggerElementRef.current?.focus?.();
    };
  }, []);

  // Keyboard focus trap within modal / confirmation dialog
  useEffect(() => {
    const handleTabTrap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const targetContainer = pendingAction
        ? (modalCardRef.current?.querySelector(`.${styles.confirmationCard}`) as HTMLElement | null)
        : modalCardRef.current;
      if (!targetContainer) return;

      const focusable = targetContainer.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;

      const firstEl = focusable[0];
      const lastEl = focusable[focusable.length - 1];

      if (event.shiftKey) {
        if (document.activeElement === firstEl) {
          event.preventDefault();
          lastEl.focus();
        }
      } else {
        if (document.activeElement === lastEl) {
          event.preventDefault();
          firstEl.focus();
        }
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

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isLifecycleSubmitting) {
        if (pendingAction) setPendingAction(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isLifecycleSubmitting, onClose, pendingAction]);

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
    <div className={styles.modalBackdrop} onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="incident-modal-title">
      <div ref={modalCardRef} className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleBlock} id="incident-modal-title">
            <span className={styles.incidentCode}>{incident.code}</span>
            <span className={`${styles.statusBadge} ${styles[`status_${incident.status}`] || ""}`}>
              {incident.status === "ANALYZING" && <span className={styles.pulseDot} />}
              {incident.status}
            </span>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.advisoryNotice}>
            <span className={styles.advisoryIcon}>🛡️</span>
            <div>
              <strong>Advisory Notice:</strong> All AI triage data, hazard classifications, and recommended units are advisory. Authority review is mandatory prior to dispatch.
            </div>
          </div>

          <div className={styles.gridDetails}>
            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>Priority</span>
              <span className={styles.gridValue}>
                {incident.effective_priority_level || "Pending"}
                {incident.priority_score !== null && incident.priority_score !== undefined
                  ? ` · ${incident.priority_score}/100`
                  : ""}
              </span>
            </div>
            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>Urgency</span>
              <span className={`${styles.urgencyBadge} ${incident.urgency ? styles[`urgency_${incident.urgency.toUpperCase()}`] : ""}`}>
                {incident.urgency || "Unspecified"}
              </span>
            </div>

            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>Reported</span>
              <span
                className={styles.gridValue}
                title={formatExactDateTime(incident.created_at, true)}
              >
                {formatIncidentTimestamp(incident.created_at)}
              </span>
            </div>

            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>People Affected</span>
              <span className={styles.gridValue}>
                {incident.people_count !== null ? `${incident.people_count} reported` : "Unknown / Unspecified"}
              </span>
            </div>

            <div className={styles.gridItem}>
              <span className={styles.gridLabel}>Analysis Status</span>
              <span className={styles.gridValue}>
                {incident.needs_manual_review
                  ? `Manual review required (${incident.analysis_attempts} attempts)`
                  : incident.status === "ANALYZING"
                  ? "AI engine processing..."
                  : "Completed"}
              </span>
            </div>
          </div>

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Location</div>
            <div className={styles.locationBox}>
              📍 {incident.location_text || "No landmark text provided"}
              <br />
              {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)} · {" "}
              <a
                href={`https://www.openstreetmap.org/?mlat=${incident.latitude}&mlon=${incident.longitude}#map=16/${incident.latitude}/${incident.longitude}`}
                target="_blank"
                rel="noreferrer"
              >
                Open in OpenStreetMap
              </a>
            </div>
          </div>

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Triage Review & Authority Override</div>
            {validationError && <p className={styles.riskChip}>⚠️ {validationError}</p>}
            {incident.status === "ANALYZING" ? (
              <span className={styles.emptyNote}>Editing is disabled while AI analysis is running.</span>
            ) : (
              <div className={styles.triageFormContainer}>
                <div className={styles.formGrid}>
                  <div className={styles.formGroup}>
                    <label htmlFor="triage-people-count" className={styles.fieldLabel}>
                      <span>People affected</span>
                      <span className={styles.fieldHint}>(leave blank for unknown)</span>
                    </label>
                    <input
                      id="triage-people-count"
                      aria-label="People affected"
                      className={styles.formInput}
                      type="number"
                      min="0"
                      placeholder="e.g. 5 (leave blank if unknown)"
                      value={peopleCount}
                      onChange={(event) => setPeopleCount(event.target.value)}
                      disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="triage-urgency" className={styles.fieldLabel}>
                      <span>Urgency level</span>
                    </label>
                    <select
                      id="triage-urgency"
                      aria-label="Urgency"
                      className={styles.formSelect}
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

                  <div className={styles.formGroup}>
                    <label htmlFor="triage-hazards" className={styles.fieldLabel}>
                      <span>Hazards</span>
                      <span className={styles.fieldHint}>(comma-separated)</span>
                    </label>
                    <input
                      id="triage-hazards"
                      aria-label="Hazards"
                      className={styles.formInput}
                      placeholder="e.g. FIRE, FLOOD, LANDSLIDE"
                      value={hazards}
                      onChange={(event) => setHazards(event.target.value)}
                      disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="triage-risk-flags" className={styles.fieldLabel}>
                      <span>Risk flags</span>
                      <span className={styles.fieldHint}>(comma-separated)</span>
                    </label>
                    <input
                      id="triage-risk-flags"
                      aria-label="Risk flags"
                      className={styles.formInput}
                      placeholder="e.g. TRAPPED_PEOPLE, FIRE_SPREADING"
                      value={riskFlags}
                      onChange={(event) => setRiskFlags(event.target.value)}
                      disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="triage-priority-override" className={styles.fieldLabel}>
                      <span>Priority override</span>
                    </label>
                    <select
                      id="triage-priority-override"
                      aria-label="Priority override"
                      className={styles.formSelect}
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

                  <div className={styles.formGroup}>
                    <label htmlFor="triage-override-reason" className={styles.fieldLabel}>
                      <span>Override reason</span>
                      <span className={styles.fieldHint}>(justification)</span>
                    </label>
                    <input
                      id="triage-override-reason"
                      aria-label="Override reason"
                      className={styles.formInput}
                      placeholder="Enter justification for manual changes..."
                      value={overrideReason}
                      onChange={(event) => setOverrideReason(event.target.value)}
                      disabled={incident.status !== "PENDING_REVIEW" || isSaving}
                    />
                  </div>

                  <div className={styles.resourceSection}>
                    <div className={styles.resourceSectionTitle}>
                      <span>Required response units</span>
                      <span className={styles.fieldHint}>(target dispatch count 0-10)</span>
                    </div>
                    <div className={styles.resourceEditGrid}>
                      {RESOURCE_TYPES.map((resource) => (
                        <div key={resource} className={styles.resourceCard}>
                          <label htmlFor={`resource-${resource}`} className={styles.resourceCardHeader}>
                            {formatResourceName(resource)}
                          </label>
                          <input
                            id={`resource-${resource}`}
                            aria-label={formatResourceName(resource)}
                            className={styles.resourceNumberInput}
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

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Hazards Identified</div>
            <div className={styles.chipsRow}>
              {incident.hazard_types && incident.hazard_types.length > 0 ? (
                incident.hazard_types.map((h) => {
                  const info = getHazardInfo(h);
                  return (
                    <span key={h} className={styles.hazardChip}>
                      <span>{info.icon}</span>
                      <span>{info.label}</span>
                    </span>
                  );
                })
              ) : (
                <span className={styles.emptyNote}>No hazards detected or awaiting analysis.</span>
              )}
            </div>
          </div>

          {incident.activeRecommendation && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>Recommended plan</div>
              <div className={styles.resourceGrid}>
                {Object.entries(incident.activeRecommendation.requested).map(([resource, count]) => (
                  <div key={resource} className={styles.resourceItem}>
                    <span className={styles.resourceName}>{formatResourceName(resource)}</span>
                    <span className={styles.resourceCount}>{count}</span>
                  </div>
                ))}
              </div>
              {incident.activeRecommendation.selected_units.length > 0 ? (
                <ul>
                  {incident.activeRecommendation.selected_units.map((unit) => (
                    <li key={unit.id}>
                      {unit.call_sign} — {unit.distance_km} km, ETA {unit.eta_minutes} min (estimated straight-line)
                    </li>
                  ))}
                </ul>
              ) : <span className={styles.emptyNote}>No units selected.</span>}
              <p>{incident.activeRecommendation.hospital ? `Hospital: ${incident.activeRecommendation.hospital.name} (${incident.activeRecommendation.hospital.distance_km} km)` : "No hospital recommendation."}</p>
              {incident.activeRecommendation.warnings.map((warning) => <p key={warning} className={styles.riskChip}>⚠️ {warning}</p>)}
              <div className={styles.summaryBox}>{incident.activeRecommendation.rationale}</div>
            </div>
          )}

          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Emergency Description</div>
            <div className={styles.summaryBox}>
              {incident.description || incident.summary || "No description provided."}
            </div>
          </div>

          {incident.summary && incident.description && incident.summary !== incident.description && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>AI Situation Summary</div>
              <div className={styles.summaryBox}>
                {incident.summary}
              </div>
            </div>
          )}

          {incident.risk_flags && incident.risk_flags.length > 0 && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>Risk Flags</div>
              <div className={styles.chipsRow}>
                {incident.risk_flags.map((flag) => (
                  <span key={flag} className={styles.riskChip}>
                    ⚠️ {flag.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            </div>
          )}

          {incident.reject_reason && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>Authority decision</div>
              <div className={styles.summaryBox}>Not confirmed: {incident.reject_reason}</div>
            </div>
          )}

          {incident.resolution_note && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>Resolution note</div>
              <div className={styles.summaryBox}>Resolved: {incident.resolution_note}</div>
            </div>
          )}

          {incident.assigned_resources && incident.assigned_resources.length > 0 && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>Assigned Resources</div>
              <ul className={styles.assignedUnitsList} aria-label="Assigned units" id="assigned-units-list">
                {incident.assigned_resources.map((res) => (
                  <li key={`${res.id}-${res.status}`}>
                    <strong>{res.call_sign}</strong> — {formatResourceName(res.type)}
                    {res.status === "RELEASED" && (
                      <span className={styles.releasedBadge}> (Released)</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {timelineEvents.length > 0 && (
            <div className={styles.sectionGroup}>
              <div className={styles.sectionTitle}>Activity timeline</div>
              <ol className={styles.timelineList}>
                {timelineEvents.map((event, index) => (
                  <li key={`${event.occurred_at}-${event.action}-${index}`} className={styles.timelineItem}>
                    <div>
                      <strong>{readableAction(event.action)}</strong>
                      <span className={styles.timelineActor}>{event.actor_type.replace(/_/g, " ").toLowerCase()}</span>
                    </div>
                    <time title={formatExactDateTime(event.occurred_at, true)}>
                      {formatIncidentTimestamp(event.occurred_at)}
                    </time>
                    {timelineDetail(event.action, event.details) && (
                      <p>{timelineDetail(event.action, event.details)}</p>
                    )}
                    {event.action === "INCIDENT_REJECTED" && incident.reject_reason && (
                      <p className={styles.timelineReason}>
                        <strong>Reason:</strong> "{incident.reject_reason}"
                      </p>
                    )}
                    {event.action === "INCIDENT_RESOLVED" && incident.resolution_note && (
                      <p className={styles.timelineReason}>
                        <strong>Resolution note:</strong> "{incident.resolution_note}"
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}


          <div className={styles.sectionGroup}>
            <div className={styles.sectionTitle}>Recommended Units</div>
            {hasResources ? (
              <div className={styles.resourceGrid}>
                {Object.entries(incident.required_resources).map(([resKey, count]) => (
                  <div key={resKey} className={styles.resourceItem}>
                    <span className={styles.resourceName}>{formatResourceName(resKey)}</span>
                    <span className={styles.resourceCount}>{count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className={styles.emptyNote}>No units recommended yet.</span>
            )}
          </div>
        </div>

        <div className={styles.modalFooter}>
          {incident.needs_manual_review && (
            <button
              type="button"
              className={styles.retryBtn}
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
                className={styles.viewBtn}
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
                className={styles.rejectBtn}
                onClick={() => openAction("reject")}
                disabled={isSaving || isLifecycleSubmitting || !onReject}
              >
                Reject
              </button>
              <button
                type="button"
                className={styles.approveBtn}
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
              className={styles.approveBtn}
              onClick={() => openAction("resolve")}
              disabled={isLifecycleSubmitting || !onResolve}
            >
              Resolve incident
            </button>
          )}
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>
            Close
          </button>
        </div>

        {pendingAction && (
          <div className={styles.confirmationBackdrop} role="alertdialog" aria-modal="true" aria-labelledby="lifecycle-confirmation-title">
            <div className={styles.confirmationCard}>
              <h2 id="lifecycle-confirmation-title">
                {pendingAction === "approve" ? "Approve and dispatch?" : pendingAction === "reject" ? "Reject incident?" : "Resolve incident?"}
              </h2>
              {pendingAction === "approve" ? (
                <div className={styles.confirmationSummary}>
                  <p><strong>{incident.code}</strong> · {incident.hazard_types.map((hazard) => getHazardInfo(hazard).label).join(", ") || "Unclassified"} · {incident.effective_priority_level || "Unprioritized"}</p>
                  <p>
                    Selected units: {incident.activeRecommendation?.selected_units.length
                      ? incident.activeRecommendation.selected_units.map((unit) => unit.call_sign).join(", ")
                      : "None selected"}
                  </p>
                  <p>Hospital: {incident.activeRecommendation?.hospital?.name || "No hospital selected"}</p>
                  <p>Confirming dispatch assigns the selected available units. Verify plan warnings before continuing.</p>
                </div>
              ) : (
                <>
                  <label htmlFor="lifecycle-note" className={styles.fieldLabel}>
                    <span>{pendingAction === "reject" ? "Rejection reason (optional)" : "Resolution note (optional)"}</span>
                    <span className={styles.fieldHint}>{actionNote.length}/{pendingAction === "reject" ? 300 : 500}</span>
                  </label>
                  <textarea
                    id="lifecycle-note"
                    className={styles.formInput}
                    rows={4}
                    maxLength={pendingAction === "reject" ? 300 : 500}
                    value={actionNote}
                    onChange={(event) => setActionNote(event.target.value)}
                    disabled={isLifecycleSubmitting}
                  />
                </>
              )}
              {lifecycleError && (
                <div className={styles.lifecycleError} role="alert">
                  <span>{lifecycleError}</span>
                  {onRefresh && <button type="button" onClick={() => void onRefresh()} disabled={isLifecycleSubmitting}>Refresh incident</button>}
                </div>
              )}
              <div className={styles.confirmationActions}>
                <button type="button" className={styles.secondaryBtn} onClick={() => setPendingAction(null)} disabled={isLifecycleSubmitting}>Cancel</button>
                <button ref={confirmButtonRef} type="button" className={pendingAction === "reject" ? styles.rejectBtn : styles.approveBtn} onClick={() => void confirmAction()} disabled={isLifecycleSubmitting}>
                  {isLifecycleSubmitting ? "Submitting..." : pendingAction === "approve" ? "Confirm dispatch" : pendingAction === "reject" ? "Confirm rejection" : "Confirm resolution"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
