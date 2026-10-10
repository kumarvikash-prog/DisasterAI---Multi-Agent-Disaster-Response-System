/**
 * TanStack Query hooks for emergency resources.
 */

import { useQuery } from "@tanstack/react-query";
import { getAuthorityIncidentById, getAuthorityIncidents } from "../../authority-incidents/api";
import { resourcesApi } from "../api";
import type { ResourceAssignmentInfo, ResourceFilters, ResourcePublic, ResourceSummaryResponse } from "../types";

export const resourceQueryKeys = {
  all: ["resources"] as const,
  list: (filters?: ResourceFilters) => ["resources", "list", filters] as const,
  summary: () => ["resources", "summary"] as const,
  assignments: () => ["resources", "active-assignments"] as const,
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

export function useResourceAssignments() {
  return useQuery<{
    assignmentsByResourceId: Record<string, ResourceAssignmentInfo>;
    assignmentsByCallSign: Record<string, ResourceAssignmentInfo>;
  }, Error>({
    queryKey: resourceQueryKeys.assignments(),
    queryFn: async () => {
      const dispatched = await getAuthorityIncidents({ status: "DISPATCHED" });
      const detailedIncidents = await Promise.all(
        dispatched.map((inc) => getAuthorityIncidentById(inc.id).catch(() => null))
      );
      const assignmentsByResourceId: Record<string, ResourceAssignmentInfo> = {};
      const assignmentsByCallSign: Record<string, ResourceAssignmentInfo> = {};

      for (const incident of detailedIncidents) {
        if (!incident || !incident.assigned_resources) continue;
        for (const res of incident.assigned_resources) {
          if (res.status === "ACTIVE") {
            const assignmentInfo: ResourceAssignmentInfo = {
              incidentId: incident.id,
              incidentCode: incident.code,
            };
            if (res.id) assignmentsByResourceId[res.id] = assignmentInfo;
            if (res.call_sign) assignmentsByCallSign[res.call_sign] = assignmentInfo;
          }
        }
      }
      return { assignmentsByResourceId, assignmentsByCallSign };
    },
    staleTime: 10_000,
  });
}
