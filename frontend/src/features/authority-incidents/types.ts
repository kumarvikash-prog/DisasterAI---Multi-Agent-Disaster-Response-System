export interface AuthorityIncidentListItem {
  id: string;
  code: string;
  status: string;
  hazard_types: string[];
  urgency: string | null;
  risk_flags: string[];
  required_resources: Record<string, number>;
  summary: string | null;
  description?: string | null;
  people_count: number | null;
  location_text: string | null;
  latitude: number;
  longitude: number;
  needs_manual_review: boolean;
  analysis_attempts: number;
  created_at: string;
  priority_score?: number | null;
  priority_level?: string | null;
  priority_override_level?: string | null;
  priority_override_reason?: string | null;
  effective_priority_level?: string | null;
  version?: number;
  destination_hospital_id?: string | null;
  /** Reason provided when an authority rejected the incident. */
  reject_reason?: string | null;
  /** Note provided when an authority resolved the incident. */
  resolution_note?: string | null;
}

export interface AuthorityIncident extends AuthorityIncidentListItem {
  /** Actual resources assigned to the incident. */
  assigned_resources?: AuthorityAssignedResource[];
  /** Auditable lifecycle events returned by the authority incident API. */
  timeline?: AuthorityTimelineEntry[];
  /** The current advisory plan, normalized from the authority API response. */
  activeRecommendation?: AuthorityRecommendation | null;
  analysis_status?: string | null;
}

export interface AuthorityAssignedResource {
  id: string;
  call_sign: string;
  type: string;
  status: string;
}


export interface AuthorityTimelineEntry {
  action: string;
  actor_type: string;
  occurred_at: string;
  details: Record<string, unknown>;
}

export interface AuthorityRecommendation {
  id: string;
  status: string;
  requested: Record<string, number>;
  selected_units: Array<{
    id: string;
    type: string;
    call_sign: string;
    distance_km: number;
    eta_minutes: number;
    estimate: boolean;
  }>;
  shortfalls: Record<string, number>;
  warnings: string[];
  hospital: { id: string; name: string; distance_km: number; available_beds: number } | null;
  rationale: string;
  source: "AI" | "MANUAL_EDIT";
  created_at: string;
}

export interface TriageUpdatePayload {
  expected_version: number;
  people_count?: number | null;
  hazard_types?: string[];
  urgency?: string | null;
  risk_flags?: string[];
  required_resources?: Record<string, number>;
  priority_override_level?: string | null;
  priority_override_reason?: string | null;
}

export interface ApproveIncidentPayload {
  expected_version: number;
  recommendation_id: string;
}

export interface RejectIncidentPayload {
  reason?: string;
}

export interface ResolveIncidentPayload {
  note?: string;
}

export interface IncidentStats {
  active: number;
  critical: number;
  dispatched: number;
  resolved: number;
}

