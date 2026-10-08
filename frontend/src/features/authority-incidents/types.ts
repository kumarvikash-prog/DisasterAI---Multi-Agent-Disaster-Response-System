export interface AuthorityIncident {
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
  /** The current advisory plan, normalized from the authority API response. */
  activeRecommendation?: AuthorityRecommendation | null;
  analysis_status?: string | null;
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
