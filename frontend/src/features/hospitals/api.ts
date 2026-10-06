/**
 * Hospitals API client functions.
 */

import { apiClient } from "../../shared/api/client";
import type { HospitalAvailabilityUpdate, HospitalPublic } from "./types";

export const hospitalsApi = {
  list: (): Promise<HospitalPublic[]> => {
    return apiClient.get<HospitalPublic[]>("/hospitals");
  },

  updateAvailability: (
    hospitalId: string,
    update: HospitalAvailabilityUpdate,
  ): Promise<HospitalPublic> => {
    return apiClient.put<HospitalPublic>(`/hospitals/${hospitalId}/availability`, update);
  },
};
