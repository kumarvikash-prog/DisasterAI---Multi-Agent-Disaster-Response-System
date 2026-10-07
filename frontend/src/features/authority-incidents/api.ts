import { apiClient } from "../../shared/api/client";
import type { AuthorityIncident } from "./types";

export const getAuthorityIncidents = () => apiClient.get<AuthorityIncident[]>("/incidents");
export const reanalyzeIncident = (id: string) => apiClient.post<{ status: string }>(`/incidents/${id}/reanalyze`);
