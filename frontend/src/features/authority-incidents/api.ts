import { apiClient } from "../../shared/api/client";
import type {
  ApproveIncidentPayload,
  AuthorityIncident,
  AuthorityRecommendation,
  IncidentStats,
  RejectIncidentPayload,
  ResolveIncidentPayload,
  TriageUpdatePayload,
} from "./types";

export interface IncidentListFilters {
  status?: string;
  priority?: string;
  hazard?: string;
  offset?: number;
  limit?: number;
}

type AuthorityIncidentApiResponse = Omit<AuthorityIncident, "activeRecommendation"> & {
  /** Current backend field name. */
  recommendation?: AuthorityRecommendation | null;
  /** Accepted during API-contract transitions without changing the modal. */
  active_recommendation?: AuthorityRecommendation | null;
  activeRecommendation?: AuthorityRecommendation | null;
};

function normalizeAuthorityIncident(incident: AuthorityIncidentApiResponse): AuthorityIncident {
  const { activeRecommendation, active_recommendation, recommendation, ...fields } = incident;
  return {
    ...fields,
    activeRecommendation:
      activeRecommendation ?? active_recommendation ?? recommendation ?? null,
  };
}

export const getIncidentStats = () => apiClient.get<IncidentStats>("/incidents/stats");

export const getAuthorityIncidents = async (filters: IncidentListFilters = {}) => {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.hazard) params.set("hazard", filters.hazard);
  if (filters.offset !== undefined) params.set("offset", String(filters.offset));
  if (filters.limit !== undefined) params.set("limit", String(filters.limit));

  const suffix = params.toString() ? `?${params.toString()}` : "";
  const incidents = await apiClient.get<AuthorityIncidentApiResponse[]>(`/incidents${suffix}`);
  return incidents.map(normalizeAuthorityIncident);
};

export const getAuthorityIncidentById = async (id: string): Promise<AuthorityIncident> => {
  const incident = await apiClient.get<AuthorityIncidentApiResponse>(`/incidents/${id}`);
  return normalizeAuthorityIncident(incident);
};
export const reanalyzeIncident = (id: string) => apiClient.post<{ status: string }>(`/incidents/${id}/reanalyze`);
export const updateIncidentTriage = async (id: string, payload: TriageUpdatePayload) => {
  const incident = await apiClient.patch<AuthorityIncidentApiResponse>(`/incidents/${id}/triage`, payload);
  return normalizeAuthorityIncident(incident);
};

export const approveIncident = async (id: string, payload: ApproveIncidentPayload) => {
  const incident = await apiClient.post<AuthorityIncidentApiResponse>(`/incidents/${id}/approve`, payload);
  return normalizeAuthorityIncident(incident);
};

export const rejectIncident = async (id: string, payload: RejectIncidentPayload = {}) => {
  const incident = await apiClient.post<AuthorityIncidentApiResponse>(`/incidents/${id}/reject`, payload);
  return normalizeAuthorityIncident(incident);
};

export const resolveIncident = async (id: string, payload: ResolveIncidentPayload = {}) => {
  const incident = await apiClient.post<AuthorityIncidentApiResponse>(`/incidents/${id}/resolve`, payload);
  return normalizeAuthorityIncident(incident);
};
