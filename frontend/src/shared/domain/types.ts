export type HazardType =
  | "FIRE"
  | "BUILDING_COLLAPSE"
  | "EARTHQUAKE"
  | "FLOOD"
  | "LANDSLIDE"
  | "ROAD_ACCIDENT"
  | "OTHER";

export type RiskFlag =
  | "TRAPPED_PEOPLE"
  | "INJURIES"
  | "FIRE_SPREADING"
  | "HAZMAT"
  | "STRUCTURAL_DAMAGE"
  | "CHILDREN_OR_ELDERLY"
  | "ROAD_BLOCKED";

export type Urgency = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type PriorityLevel = Urgency;

export interface PriorityInput {
  hazards: HazardType[];
  peopleCount: number | null;
  urgency: Urgency | null;
  riskFlags: RiskFlag[];
}

export interface PriorityParts {
  hazard: number;
  people: number;
  urgency: number;
  risk: number;
}

export interface PriorityResult {
  score: number;
  level: PriorityLevel;
  parts: PriorityParts;
}
