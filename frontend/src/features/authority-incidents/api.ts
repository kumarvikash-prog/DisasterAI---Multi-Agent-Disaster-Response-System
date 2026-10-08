import { apiClient } from "../../shared/api/client";
import type { AuthorityIncident, TriageUpdatePayload } from "./types";

export interface IncidentListFilters {
  status?: string;
  priority?: string;
  hazard?: string;
}

export const getAuthorityIncidents = (filters: IncidentListFilters = {}) => {
  const query = new URLSearchParams(
    Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  const suffix = query.size ? `?${query.toString()}` : "";
  return apiClient.get<AuthorityIncident[]>(`/incidents${suffix}`);
};
export const reanalyzeIncident = (id: string) => apiClient.post<{ status: string }>(`/incidents/${id}/reanalyze`);
export const updateIncidentTriage = (id: string, payload: TriageUpdatePayload) =>
  apiClient.patch<AuthorityIncident>(`/incidents/${id}/triage`, payload);
