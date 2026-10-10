/**
 * TypeScript types and schemas for the Resources module.
 */

export type ResourceType = "AMBULANCE" | "FIRE_TRUCK" | "RESCUE_TEAM" | "MEDICAL_TEAM";
export type ResourceStatus = "AVAILABLE" | "ASSIGNED";

export interface ResourcePublic {
  id: string;
  type: ResourceType;
  call_sign: string;
  home_base_name: string;
  home_latitude: number;
  home_longitude: number;
  status: ResourceStatus;
  created_at: string;
  updated_at: string;
  assigned_incident_id?: string | null;
  assigned_incident_code?: string | null;
}

export interface ResourceAssignmentInfo {
  incidentId: string;
  incidentCode: string;
}

export interface ResourceTypeCount {
  type: ResourceType;
  total: number;
  available: number;
  assigned: number;
  needed?: number;
}

export interface ResourceSummaryResponse {
  types: ResourceTypeCount[];
  total_units: number;
  total_available: number;
  total_assigned: number;
  total_needed?: number;
}

export interface ResourceFilters {
  type?: ResourceType | "";
  status?: ResourceStatus | "";
}

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  AMBULANCE: "Ambulance",
  FIRE_TRUCK: "Fire Truck",
  RESCUE_TEAM: "Rescue Team",
  MEDICAL_TEAM: "Medical Team",
};

export const RESOURCE_TYPE_ICONS: Record<ResourceType, string> = {
  AMBULANCE: "🚑",
  FIRE_TRUCK: "🚒",
  RESCUE_TEAM: "🛟",
  MEDICAL_TEAM: "🩺",
};
