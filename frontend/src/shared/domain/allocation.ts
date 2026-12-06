import { etaMinutes, haversineKm, type LatLng } from "./geo";
import type { HazardType, RiskFlag } from "./types";

export type ResourceKey = "ambulance" | "fire_truck" | "rescue_team" | "medical_team";
export type Required = Record<ResourceKey, number>;
export type AllocationWarning = "SHORTFALL" | "NO_HOSPITAL_CAPACITY";

export interface Unit {
  id: string;
  callSign: string;
  type: ResourceKey;
  base: string;
  lat: number;
  lng: number;
  isAvailable: boolean;
}

export interface Hospital {
  id: string;
  name: string;
  lat: number;
  lng: number;
  totalBeds: number;
  availableBeds: number;
  icuAvailable: number;
}

export interface PlannedUnit {
  id: string;
  callSign: string;
  type: ResourceKey;
  base: string;
  lat: number;
  lng: number;
  rawDistanceKm: number;
  distanceKm: number;
  etaMinutes: number;
}

export interface PlannedHospital {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rawDistanceKm: number;
  distanceKm: number;
  availableBeds: number;
  icuAvailable: number;
}

export interface Plan {
  units: PlannedUnit[];
  shortfall: Partial<Required>;
  hospital: PlannedHospital | null;
  warnings: AllocationWarning[];
}

export const RESOURCE_ORDER: ReadonlyArray<ResourceKey> = [
  "ambulance",
  "fire_truck",
  "rescue_team",
  "medical_team",
];

const MAX_UNITS_PER_TYPE = 10;

const FALLBACK_TABLE: Record<HazardType, Partial<Required>> = {
  FIRE: { fire_truck: 1 },
  BUILDING_COLLAPSE: { rescue_team: 1, ambulance: 1 },
  EARTHQUAKE: { rescue_team: 1, ambulance: 1, medical_team: 1 },
  FLOOD: { rescue_team: 1 },
  LANDSLIDE: { rescue_team: 1 },
  ROAD_ACCIDENT: { ambulance: 1 },
  OTHER: {},
};

function roundToTwo(value: number): number {
  const scaled = value * 100;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  let rounded: number;
  if (diff > 0.5) rounded = floor + 1;
  else if (diff < 0.5) rounded = floor;
  else rounded = floor % 2 === 0 ? floor : floor + 1;
  return rounded / 100;
}

function compareLex(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function emptyRequired(): Required {
  return { ambulance: 0, fire_truck: 0, rescue_team: 0, medical_team: 0 };
}

export function clampCounts(counts: Partial<Required>): Required {
  const out = emptyRequired();
  for (const key of RESOURCE_ORDER) {
    const raw = counts[key] ?? 0;
    out[key] = Math.max(0, Math.min(MAX_UNITS_PER_TYPE, raw));
  }
  return out;
}

export function fallbackResources(hazards: ReadonlyArray<HazardType>): Required {
  const out = emptyRequired();
  for (const hazard of hazards) {
    const table = FALLBACK_TABLE[hazard];
    if (!table) continue;
    for (const key of RESOURCE_ORDER) {
      const val = table[key] ?? 0;
      if (val > out[key]) {
        out[key] = val;
      }
    }
  }
  return out;
}

export function applySafetyFloors(
  counts: Partial<Required>,
  hazards: ReadonlyArray<HazardType>,
  riskFlags: ReadonlyArray<RiskFlag>,
  peopleCount: number | null,
): Required {
  const out = clampCounts(counts);
  const hazardSet = new Set(hazards);
  const flagSet = new Set(riskFlags);

  if (hazardSet.has("FIRE")) {
    out.fire_truck = Math.max(out.fire_truck, 1);
  }
  if (hazardSet.has("BUILDING_COLLAPSE") || hazardSet.has("EARTHQUAKE")) {
    out.rescue_team = Math.max(out.rescue_team, 1);
  }
  if (flagSet.has("TRAPPED_PEOPLE")) {
    out.rescue_team = Math.max(out.rescue_team, 1);
  }
  if (flagSet.has("INJURIES") && (peopleCount ?? 0) >= 1) {
    out.ambulance = Math.max(out.ambulance, 1);
  }
  return out;
}

export function planAllocation(input: {
  site: LatLng;
  required: Required;
  units: Unit[];
  hospitals: Hospital[];
}): Plan {
  const normalized = clampCounts(input.required);
  const plannedUnits: PlannedUnit[] = [];
  const shortfall: Partial<Required> = {};
  const warnings: AllocationWarning[] = [];

  for (const type of RESOURCE_ORDER) {
    const count = normalized[type];
    if (count === 0) continue;

    const candidates = input.units
      .filter((u) => u.isAvailable && u.type === type)
      .map((u) => ({
        unit: u,
        rawKm: haversineKm(input.site, { lat: u.lat, lng: u.lng }),
      }))
      .sort(
        (a, b) =>
          a.rawKm - b.rawKm ||
          compareLex(a.unit.callSign, b.unit.callSign) ||
          compareLex(a.unit.id, b.unit.id),
      );

    const selected = candidates.slice(0, count);
    const missing = count - selected.length;
    if (missing > 0) {
      shortfall[type] = missing;
      if (!warnings.includes("SHORTFALL")) {
        warnings.push("SHORTFALL");
      }
    }

    for (const item of selected) {
      plannedUnits.push({
        id: item.unit.id,
        callSign: item.unit.callSign,
        type: item.unit.type,
        base: item.unit.base,
        lat: item.unit.lat,
        lng: item.unit.lng,
        rawDistanceKm: item.rawKm,
        distanceKm: roundToTwo(item.rawKm),
        etaMinutes: etaMinutes(item.rawKm),
      });
    }
  }

  let hospital: PlannedHospital | null = null;
  if (normalized.ambulance > 0) {
    const candidates = input.hospitals
      .filter((h) => h.availableBeds >= 1)
      .map((h) => ({
        hospital: h,
        rawKm: haversineKm(input.site, { lat: h.lat, lng: h.lng }),
      }))
      .sort(
        (a, b) =>
          a.rawKm - b.rawKm ||
          compareLex(a.hospital.name, b.hospital.name) ||
          compareLex(a.hospital.id, b.hospital.id),
      );

    if (candidates.length > 0) {
      const best = candidates[0];
      hospital = {
        id: best.hospital.id,
        name: best.hospital.name,
        lat: best.hospital.lat,
        lng: best.hospital.lng,
        rawDistanceKm: best.rawKm,
        distanceKm: roundToTwo(best.rawKm),
        availableBeds: best.hospital.availableBeds,
        icuAvailable: best.hospital.icuAvailable,
      };
    } else {
      warnings.push("NO_HOSPITAL_CAPACITY");
    }
  }

  return {
    units: plannedUnits,
    shortfall,
    hospital,
    warnings,
  };
}
