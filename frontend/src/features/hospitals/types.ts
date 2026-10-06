/**
 * TypeScript types and schemas for the Hospitals module.
 */

export interface HospitalPublic {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  total_beds: number;
  available_beds: number;
  icu_total: number;
  icu_available: number;
  updated_at: string;
  updated_by: string | null;
}

export interface HospitalAvailabilityUpdate {
  total_beds: number;
  available_beds: number;
  icu_total: number;
  icu_available: number;
  expected_updated_at?: string | null;
}

export interface HospitalCapacityFormValues {
  total_beds: number;
  available_beds: number;
  icu_total: number;
  icu_available: number;
}
