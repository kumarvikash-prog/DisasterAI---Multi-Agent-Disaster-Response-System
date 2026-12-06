import type {
  HazardType,
  PriorityInput,
  PriorityLevel,
  PriorityResult,
  RiskFlag,
  Urgency,
} from "./types";

const WEIGHT_HAZARD = 0.35;
const WEIGHT_PEOPLE = 0.3;
const WEIGHT_URGENCY = 0.25;
const WEIGHT_RISK = 0.1;

const HAZARD_WEIGHTS: Record<HazardType, number> = {
  BUILDING_COLLAPSE: 0.9,
  EARTHQUAKE: 0.9,
  FIRE: 0.85,
  FLOOD: 0.75,
  LANDSLIDE: 0.7,
  ROAD_ACCIDENT: 0.6,
  OTHER: 0.4,
};

const HAZARD_MULTI_BONUS = 0.05;

const URGENCY_WEIGHTS: Record<Urgency, number> = {
  LOW: 0.25,
  MEDIUM: 0.5,
  HIGH: 0.75,
  CRITICAL: 1.0,
};

const PEOPLE_LOG_DENOMINATOR = 101;
const RISK_FLAG_STEP = 0.34;

function hazardFactor(hazardTypes: readonly HazardType[]): number {
  const unique = new Set<HazardType>();
  for (const h of hazardTypes) {
    if (h in HAZARD_WEIGHTS) {
      unique.add(h);
    }
  }
  if (unique.size === 0) {
    return HAZARD_WEIGHTS.OTHER;
  }
  let maxWeight = 0;
  for (const h of unique) {
    if (HAZARD_WEIGHTS[h] > maxWeight) {
      maxWeight = HAZARD_WEIGHTS[h];
    }
  }
  return Math.min(1.0, maxWeight + HAZARD_MULTI_BONUS * (unique.size - 1));
}

function peopleFactor(peopleCount: number | null): number {
  if (peopleCount === null || peopleCount <= 0) {
    return 0.0;
  }
  return Math.min(1.0, Math.log10(1 + peopleCount) / Math.log10(PEOPLE_LOG_DENOMINATOR));
}

function urgencyFactor(urgency: Urgency | null): number {
  const key = urgency ?? "MEDIUM";
  return URGENCY_WEIGHTS[key] ?? URGENCY_WEIGHTS.MEDIUM;
}

const KNOWN_RISK_FLAGS = new Set<RiskFlag>([
  "TRAPPED_PEOPLE",
  "INJURIES",
  "FIRE_SPREADING",
  "HAZMAT",
  "STRUCTURAL_DAMAGE",
  "CHILDREN_OR_ELDERLY",
  "ROAD_BLOCKED",
]);

function riskFactor(riskFlags: readonly RiskFlag[]): number {
  const unique = new Set<RiskFlag>();
  for (const flag of riskFlags) {
    if (KNOWN_RISK_FLAGS.has(flag)) {
      unique.add(flag);
    }
  }
  return Math.min(1.0, RISK_FLAG_STEP * unique.size);
}

/** Match Python's round-half-to-even so browser scores match the backend on exact .5 boundaries. */
function roundHalfToEven(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) {
    return floor + 1;
  }
  if (diff < 0.5) {
    return floor;
  }
  return floor % 2 === 0 ? floor : floor + 1;
}

export function scoreToLevel(score: number): PriorityLevel {
  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 25) return "MEDIUM";
  return "LOW";
}

export function computePriority(input: PriorityInput): PriorityResult {
  const hazard = 100 * WEIGHT_HAZARD * hazardFactor(input.hazards);
  const people = 100 * WEIGHT_PEOPLE * peopleFactor(input.peopleCount);
  const urgency = 100 * WEIGHT_URGENCY * urgencyFactor(input.urgency);
  const risk = 100 * WEIGHT_RISK * riskFactor(input.riskFlags);

  const rawScore = 100 * (
    WEIGHT_HAZARD * hazardFactor(input.hazards) +
    WEIGHT_PEOPLE * peopleFactor(input.peopleCount) +
    WEIGHT_URGENCY * urgencyFactor(input.urgency) +
    WEIGHT_RISK * riskFactor(input.riskFlags)
  );
  const score = Math.max(0, Math.min(100, roundHalfToEven(rawScore)));

  return {
    score,
    level: scoreToLevel(score),
    parts: {
      hazard,
      people,
      urgency,
      risk,
    },
  };
}
