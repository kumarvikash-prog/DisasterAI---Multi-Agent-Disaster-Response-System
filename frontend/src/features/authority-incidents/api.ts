import { apiClient } from "../../shared/api/client";
import type { AuthorityIncident, AuthorityRecommendation, TriageUpdatePayload } from "./types";

export interface IncidentListFilters {
  status?: string;
  priority?: string;
  hazard?: string;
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

export const getAuthorityIncidents = async (filters: IncidentListFilters = {}) => {
  const query = new URLSearchParams(
    Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  const suffix = query.size ? `?${query.toString()}` : "";
  const incidents = await apiClient.get<AuthorityIncidentApiResponse[]>(`/incidents${suffix}`);
  return incidents.map(normalizeAuthorityIncident);
};
export const reanalyzeIncident = (id: string) => apiClient.post<{ status: string }>(`/incidents/${id}/reanalyze`);
export const updateIncidentTriage = async (id: string, payload: TriageUpdatePayload) => {
  const incident = await apiClient.patch<AuthorityIncidentApiResponse>(`/incidents/${id}/triage`, payload);
  return normalizeAuthorityIncident(incident);
};
