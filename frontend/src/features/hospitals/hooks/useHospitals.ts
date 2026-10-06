/**
 * TanStack Query hooks for hospitals.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { hospitalsApi } from "../api";
import type { HospitalAvailabilityUpdate, HospitalPublic } from "../types";

export const hospitalQueryKeys = {
  all: ["hospitals"] as const,
  list: () => ["hospitals", "list"] as const,
};

export function useHospitals() {
  return useQuery<HospitalPublic[], Error>({
    queryKey: hospitalQueryKeys.list(),
    queryFn: () => hospitalsApi.list(),
    staleTime: 10_000,
  });
}

export function useUpdateHospitalAvailability() {
  const queryClient = useQueryClient();

  return useMutation<
    HospitalPublic,
    Error,
    { hospitalId: string; update: HospitalAvailabilityUpdate }
  >({
    mutationFn: ({ hospitalId, update }) =>
      hospitalsApi.updateAvailability(hospitalId, update),
    onSuccess: (updatedHospital) => {
      // Update cache directly and invalidate to guarantee sync
      queryClient.setQueryData<HospitalPublic[]>(
        hospitalQueryKeys.list(),
        (old) => {
          if (!old) return [updatedHospital];
          return old.map((h) => (h.id === updatedHospital.id ? updatedHospital : h));
        },
      );
      void queryClient.invalidateQueries({ queryKey: hospitalQueryKeys.list() });
    },
  });
}
