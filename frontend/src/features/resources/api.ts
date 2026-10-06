/**
 * Resources API client functions.
 */

import { apiClient } from "../../shared/api/client";
import type { ResourceFilters, ResourcePublic, ResourceSummaryResponse } from "./types";

export const resourcesApi = {
  list: (filters?: ResourceFilters): Promise<ResourcePublic[]> => {
    const params = new URLSearchParams();
    if (filters?.type) params.append("type", filters.type);
    if (filters?.status) params.append("status", filters.status);
    const query = params.toString() ? `?${params.toString()}` : "";
    return apiClient.get<ResourcePublic[]>(`/resources${query}`);
  },

  summary: (): Promise<ResourceSummaryResponse> => {
    return apiClient.get<ResourceSummaryResponse>("/resources/summary");
  },
};
