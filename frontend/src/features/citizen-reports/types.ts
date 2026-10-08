/**
 * Type definitions for Citizen Reporting (M1.3).
 */

export interface ReportCreateRequest {
  description: string;
  people_count?: number | null;
  latitude: number;
  longitude: number;
  location_text?: string | null;
}

export interface ReportResponse {
  id: string;
  incident_id: string;
  incident_code: string;
  status: string;
  citizen_status: string;
  description: string;
  people_count: number | null;
  latitude: number;
  longitude: number;
  location_text: string | null;
  reject_reason?: string | null;
  resolution_note?: string | null;
  response_resources?: Record<string, number> | null;
  created_at: string;
}


export type CitizenStatusLabel =
  | "Under Review"
  | "Dispatched"
  | "Resolved"
  | "Not Confirmed";
