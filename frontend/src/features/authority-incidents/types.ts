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
  needs_manual_review: boolean;
  analysis_attempts: number;
  created_at: string;
}
