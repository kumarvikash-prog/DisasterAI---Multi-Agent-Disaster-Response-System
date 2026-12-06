import type { HazardType, PriorityInput, PriorityLevel, RiskFlag, Urgency } from "./types";

export interface PrimaryScenarioSpec {
  code: string;
  statusLabel: string;
  headline: string;
  suggestionText: string;
  priorityInput: PriorityInput;
}

export interface PeerScenarioIncident {
  code: string;
  hazardLabel: string;
  statusLabel: string;
  score: number;
  level: PriorityLevel;
}

export const PRIMARY_SCENARIO: PrimaryScenarioSpec = {
  code: "INC-000123",
  statusLabel: "Awaiting approval",
  headline: "Building collapse, 15 people trapped",
  suggestionText:
    "Suggested: AMB-07, AMB-08 and RT-01, to Railway District Hospital. About 1 min away (estimated).",
  priorityInput: {
    hazards: ["BUILDING_COLLAPSE" satisfies HazardType],
    peopleCount: 15,
    urgency: "CRITICAL" satisfies Urgency,
    riskFlags: ["TRAPPED_PEOPLE", "INJURIES"] satisfies RiskFlag[],
  },
};

export const PEER_SCENARIO_INCIDENTS: ReadonlyArray<PeerScenarioIncident> = [
  {
    code: "INC-000121",
    hazardLabel: "Fire",
    statusLabel: "Dispatched",
    score: 62,
    level: "HIGH",
  },
  {
    code: "INC-000122",
    hazardLabel: "Road accident",
    statusLabel: "Pending review",
    score: 44,
    level: "MEDIUM",
  },
  {
    code: "INC-000120",
    hazardLabel: "Flood",
    statusLabel: "Resolved",
    score: 36,
    level: "MEDIUM",
  },
];
