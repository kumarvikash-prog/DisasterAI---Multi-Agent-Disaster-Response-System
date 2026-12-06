import { applySafetyFloors, type Hospital, type Required, type Unit } from "../../../shared/domain/allocation";
import type { LatLng } from "../../../shared/domain/geo";
import { PEER_SCENARIO_INCIDENTS, PRIMARY_SCENARIO } from "../../../shared/domain/scenario";
import type { HazardType, RiskFlag, Urgency } from "../../../shared/domain/types";

export { PEER_SCENARIO_INCIDENTS, PRIMARY_SCENARIO };

export const DEMO_INCIDENT_CODE = PRIMARY_SCENARIO.code;

export const DEMO_INCIDENT_SITE: LatLng = {
  lat: 23.2672,
  lng: 77.4125,
};

export const DEMO_REPORT_TEXT =
  "Building collapsed near the railway station, around 15 people trapped, ambulance needed urgently.";

export const DEMO_AI_SUMMARY =
  "Building collapse near the railway station with about 15 people reported trapped. Ambulance requested.";

export const DEMO_LANDMARK = "Railway station";

export const DEMO_FIRE_STATIONS: ReadonlyArray<{
  code: string;
  name: string;
  lat: number;
  lng: number;
}> = [
  { code: "FS-A", name: "Fire station A", lat: 23.265, lng: 77.4 },
  { code: "FS-B", name: "Fire station B", lat: 23.28, lng: 77.45 },
  { code: "FS-C", name: "Fire station C", lat: 23.23, lng: 77.43 },
  { code: "FS-D", name: "Fire station D", lat: 23.305, lng: 77.39 },
];

export const DEMO_HOSPITALS: Hospital[] = [
  {
    id: "Central City Hospital",
    name: "Central City Hospital",
    lat: 23.2599,
    lng: 77.4126,
    totalBeds: 120,
    availableBeds: 40,
    icuAvailable: 6,
  },
  {
    id: "Lakeview General Hospital",
    name: "Lakeview General Hospital",
    lat: 23.238,
    lng: 77.401,
    totalBeds: 80,
    availableBeds: 25,
    icuAvailable: 3,
  },
  {
    id: "North Valley Medical Centre",
    name: "North Valley Medical Centre",
    lat: 23.3,
    lng: 77.43,
    totalBeds: 60,
    availableBeds: 18,
    icuAvailable: 2,
  },
  {
    id: "Railway District Hospital",
    name: "Railway District Hospital",
    lat: 23.269,
    lng: 77.418,
    totalBeds: 100,
    availableBeds: 30,
    icuAvailable: 4,
  },
  {
    id: "East Point Hospital",
    name: "East Point Hospital",
    lat: 23.25,
    lng: 77.47,
    totalBeds: 50,
    availableBeds: 15,
    icuAvailable: 2,
  },
  {
    id: "West End Trauma Centre",
    name: "West End Trauma Centre",
    lat: 23.24,
    lng: 77.36,
    totalBeds: 70,
    availableBeds: 20,
    icuAvailable: 5,
  },
];

function buildDemoUnits(): Unit[] {
  const units: Unit[] = [];

  for (let i = 0; i < 12; i += 1) {
    const id = `AMB-${String(i + 1).padStart(2, "0")}`;
    const hospital = DEMO_HOSPITALS[Math.floor(i / 2)];
    units.push({
      id,
      callSign: id,
      type: "ambulance",
      base: hospital.name,
      lat: hospital.lat,
      lng: hospital.lng,
      isAvailable: true,
    });
  }

  for (let i = 0; i < DEMO_FIRE_STATIONS.length; i += 1) {
    const station = DEMO_FIRE_STATIONS[i];
    const ftId = `FT-0${i + 1}`;
    units.push({
      id: ftId,
      callSign: ftId,
      type: "fire_truck",
      base: station.name,
      lat: station.lat,
      lng: station.lng,
      isAvailable: true,
    });
  }

  for (let i = 0; i < DEMO_FIRE_STATIONS.length; i += 1) {
    const station = DEMO_FIRE_STATIONS[i];
    const rtId = `RT-0${i + 1}`;
    units.push({
      id: rtId,
      callSign: rtId,
      type: "rescue_team",
      base: station.name,
      lat: station.lat,
      lng: station.lng,
      isAvailable: true,
    });
  }

  for (let i = 0; i < 4; i += 1) {
    const hospital = DEMO_HOSPITALS[i];
    const mtId = `MT-0${i + 1}`;
    units.push({
      id: mtId,
      callSign: mtId,
      type: "medical_team",
      base: hospital.name,
      lat: hospital.lat,
      lng: hospital.lng,
      isAvailable: true,
    });
  }

  return units;
}

export const DEMO_UNITS: Unit[] = buildDemoUnits();

// INC-000121 (dispatched fire) holds AMB-03 and FT-03
export const DEMO_BUSY_UNIT_IDS: ReadonlyArray<string> = ["AMB-03", "FT-03"];

export const DEMO_AI_RESULT: {
  hazards: HazardType[];
  urgency: Urgency;
  riskFlags: RiskFlag[];
  peopleCount: number;
  required: Required;
} = {
  hazards: ["BUILDING_COLLAPSE"],
  urgency: "CRITICAL",
  riskFlags: ["TRAPPED_PEOPLE", "INJURIES"],
  peopleCount: 15,
  required: applySafetyFloors(
    { ambulance: 2, fire_truck: 0, rescue_team: 1, medical_team: 0 },
    ["BUILDING_COLLAPSE"],
    ["TRAPPED_PEOPLE", "INJURIES"],
    15,
  ),
};
