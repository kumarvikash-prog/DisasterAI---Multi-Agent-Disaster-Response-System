/**
 * TanStack Query hooks for emergency resources.
 */

import { useQuery } from "@tanstack/react-query";
import { resourcesApi } from "../api";
import type { ResourceFilters, ResourcePublic, ResourceSummaryResponse } from "../types";

export const resourceQueryKeys = {
  all: ["resources"] as const,
  list: (filters?: ResourceFilters) => ["resources", "list", filters] as const,
  summary: () => ["resources", "summary"] as const,
};

export function useResources(filters?: ResourceFilters) {
  return useQuery<ResourcePublic[], Error>({
    queryKey: resourceQueryKeys.list(filters),
    queryFn: () => resourcesApi.list(filters),
    staleTime: 10_000,
  });
}

export function useResourceSummary() {
  return useQuery<ResourceSummaryResponse, Error>({
    queryKey: resourceQueryKeys.summary(),
    queryFn: () => resourcesApi.summary(),
    staleTime: 10_000,
  });
}
