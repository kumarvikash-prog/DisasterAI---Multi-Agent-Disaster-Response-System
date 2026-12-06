import {
  clampCounts,
  emptyRequired,
  fallbackResources,
  planAllocation,
  type Hospital,
  type Plan,
  type Required,
  type Unit,
} from "../../../shared/domain/allocation";
import { haversineKm } from "../../../shared/domain/geo";
import { computePriority } from "../../../shared/domain/priority";
import type {
  HazardType,
  PriorityLevel,
  PriorityResult,
  RiskFlag,
  Urgency,
} from "../../../shared/domain/types";
import {
  DEMO_AI_RESULT,
  DEMO_BUSY_UNIT_IDS,
  DEMO_HOSPITALS,
  DEMO_INCIDENT_CODE,
  DEMO_INCIDENT_SITE,
  DEMO_UNITS,
  PEER_SCENARIO_INCIDENTS,
} from "./scenario";

export type DemoStatus =
  | "SUBMITTED"
  | "ANALYZING"
  | "PENDING_REVIEW"
  | "DISPATCHED"
  | "RESOLVED"
  | "REJECTED";

export type AiOutcome = "ok" | "failed";

export interface OverrideInfo {
  level: PriorityLevel;
  reason: string;
}

export interface Triage {
  hazards: HazardType[];
  riskFlags: RiskFlag[];
  urgency: Urgency | null;
  peopleCount: number | null;
  required: Required;
  override: OverrideInfo | null;
}

export interface ConflictState {
  status: "off" | "armed" | "hit" | "done";
  unitId: string | null;
}

export interface LogEntry {
  time: string;
  actor: "Citizen" | "System" | "AI" | "Authority";
  text: string;
}

export interface DemoState {
  step: number;
  reached: number;
  status: DemoStatus;
  aiOutcome: AiOutcome;
  triage: Triage;
  beds: Record<string, number>;
  planBeds: Record<string, number>;
  takenUnitIds: string[];
  conflict: ConflictState;
  assignedUnitIds: string[];
  approvedPlan: Plan | null;
  rejectReason: string;
  resolutionNote: string;
  log: LogEntry[];
}

export type DemoAction =
  | { type: "START_ANALYSIS" }
  | { type: "ANALYSIS_FINISHED" }
  | { type: "TOGGLE_AI_FAILURE" }
  | { type: "EDIT_TRIAGE"; patch: Partial<Triage> }
  | { type: "SET_BEDS"; hospitalId: string; beds: number }
  | { type: "REFRESH_PLAN" }
  | { type: "ARM_CONFLICT" }
  | { type: "APPROVE" }
  | { type: "REJECT"; reason: string }
  | { type: "RELEASE_UNIT"; unitId: string }
  | { type: "REPLACE_UNIT"; unitId: string; withId: string }
  | { type: "ADD_UNIT"; unitId: string }
  | { type: "RESOLVE"; note: string }
  | { type: "GO_TO"; step: number }
  | { type: "RESET" };

export function formatLabel(raw: string): string {
  return raw.charAt(0) + raw.slice(1).toLowerCase().replace(/_/g, " ");
}

function initialBedsMap(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of DEMO_HOSPITALS) {
    out[h.id] = h.availableBeds;
  }
  return out;
}

function appendLog(
  base: LogEntry[],
  entries: ReadonlyArray<[LogEntry["actor"], string]>,
): LogEntry[] {
  const next = base.slice();
  for (const [actor, text] of entries) {
    const totalSeconds = 15 * 3600 + 12 * 60 + next.length * 23;
    const pad = (n: number) => String(n).padStart(2, "0");
    const time = `${pad(Math.floor(totalSeconds / 3600))}:${pad(
      Math.floor(totalSeconds / 60) % 60,
    )}:${pad(totalSeconds % 60)}`;
    next.push({ time, actor, text });
  }
  return next;
}

export function initialDemoState(): DemoState {
  const beds = initialBedsMap();
  return {
    step: 0,
    reached: 0,
    status: "SUBMITTED",
    aiOutcome: "ok",
    triage: {
      hazards: [],
      riskFlags: [],
      urgency: null,
      peopleCount: 15,
      required: emptyRequired(),
      override: null,
    },
    beds,
    planBeds: { ...beds },
    takenUnitIds: [],
    conflict: { status: "off", unitId: null },
    assignedUnitIds: [],
    approvedPlan: null,
    rejectReason: "",
    resolutionNote: "Site cleared, casualties handed over",
    log: [
      {
        time: "15:12:00",
        actor: "Citizen",
        text: `Report submitted. Incident ${DEMO_INCIDENT_CODE} created.`,
      },
    ],
  };
}

function buildPlanningUnits(s: DemoState, includeAssignedAsBusy: boolean): Unit[] {
  const blocked = new Set<string>([...DEMO_BUSY_UNIT_IDS, ...s.takenUnitIds]);
  if (includeAssignedAsBusy) {
    for (const id of s.assignedUnitIds) {
      blocked.add(id);
    }
  }
  return DEMO_UNITS.map((u) => ({
    ...u,
    isAvailable: !blocked.has(u.id),
  }));
}

function buildPlanningHospitals(bedsMap: Record<string, number>): Hospital[] {
  return DEMO_HOSPITALS.map((h) => ({
    ...h,
    availableBeds: bedsMap[h.id] ?? h.availableBeds,
  }));
}

export function selectDemoPlan(s: DemoState): Plan {
  if ((s.status === "DISPATCHED" || s.status === "RESOLVED") && s.approvedPlan) {
    return s.approvedPlan;
  }
  return planAllocation({
    site: DEMO_INCIDENT_SITE,
    required: s.triage.required,
    units: buildPlanningUnits(s, false),
    hospitals: buildPlanningHospitals(s.planBeds),
  });
}

export function selectFreeUnitsByType(
  s: DemoState,
  type: Unit["type"],
): Array<Unit & { distanceKm: number }> {
  const blocked = new Set<string>([
    ...DEMO_BUSY_UNIT_IDS,
    ...s.takenUnitIds,
    ...s.assignedUnitIds,
  ]);
  return DEMO_UNITS.filter((u) => u.type === type && !blocked.has(u.id))
    .map((u) => ({
      ...u,
      distanceKm: haversineKm(DEMO_INCIDENT_SITE, { lat: u.lat, lng: u.lng }),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm || a.callSign.localeCompare(b.callSign));
}

export function selectDemoPriority(s: DemoState): PriorityResult & {
  effectiveLevel: PriorityLevel;
} {
  const computed = computePriority({
    hazards: s.triage.hazards,
    peopleCount: s.triage.peopleCount,
    urgency: s.triage.urgency,
    riskFlags: s.triage.riskFlags,
  });
  return {
    ...computed,
    effectiveLevel: s.triage.override ? s.triage.override.level : computed.level,
  };
}

export interface DemoQueueIncident {
  code: string;
  hazard: string;
  score: number;
  level: PriorityLevel;
  status: DemoStatus;
  scored: boolean;
}

export function selectDemoIncidents(s: DemoState): DemoQueueIncident[] {
  const analysed = s.status !== "SUBMITTED" && s.status !== "ANALYZING";
  const priority = selectDemoPriority(s);
  const primaryHazard =
    analysed && s.triage.hazards.length > 0
      ? s.triage.hazards.map(formatLabel).join(", ")
      : "Not analysed";

  return [
    {
      code: DEMO_INCIDENT_CODE,
      hazard: primaryHazard,
      score: priority.score,
      level: priority.effectiveLevel,
      status: s.status,
      scored: analysed,
    },
    {
      code: PEER_SCENARIO_INCIDENTS[0].code,
      hazard: PEER_SCENARIO_INCIDENTS[0].hazardLabel,
      score: PEER_SCENARIO_INCIDENTS[0].score,
      level: PEER_SCENARIO_INCIDENTS[0].level,
      status: "DISPATCHED",
      scored: true,
    },
    {
      code: PEER_SCENARIO_INCIDENTS[1].code,
      hazard: PEER_SCENARIO_INCIDENTS[1].hazardLabel,
      score: PEER_SCENARIO_INCIDENTS[1].score,
      level: PEER_SCENARIO_INCIDENTS[1].level,
      status: s.takenUnitIds.length > 0 ? "DISPATCHED" : "PENDING_REVIEW",
      scored: true,
    },
    {
      code: PEER_SCENARIO_INCIDENTS[2].code,
      hazard: PEER_SCENARIO_INCIDENTS[2].hazardLabel,
      score: PEER_SCENARIO_INCIDENTS[2].score,
      level: PEER_SCENARIO_INCIDENTS[2].level,
      status: "RESOLVED",
      scored: true,
    },
  ];
}

export function demoReducer(s: DemoState, a: DemoAction): DemoState {
  switch (a.type) {
    case "RESET": {
      return initialDemoState();
    }

    case "GO_TO": {
      const target = a.step;
      if (target < 0 || target > 7) return s;
      if (s.status === "SUBMITTED" && target > 0) return s;
      if (s.status === "ANALYZING" && target !== 1) return s;
      if (s.status === "REJECTED" && target > 5) return s;
      if (s.status === "PENDING_REVIEW" && target > 5) return s;
      if (target > s.reached && target !== s.step + 1) return s;
      if (target === s.step) return s;
      return {
        ...s,
        step: target,
        reached: Math.max(s.reached, target),
      };
    }

    case "START_ANALYSIS": {
      if (s.status !== "SUBMITTED") return s;
      return {
        ...s,
        status: "ANALYZING",
        step: 1,
        reached: Math.max(s.reached, 1),
        log: appendLog(s.log, [["System", "AI analysis started."]]),
      };
    }

    case "ANALYSIS_FINISHED": {
      if (s.status !== "ANALYZING") return s;
      return {
        ...s,
        status: "PENDING_REVIEW",
        aiOutcome: "ok",
        triage: {
          hazards: [...DEMO_AI_RESULT.hazards],
          riskFlags: [...DEMO_AI_RESULT.riskFlags],
          urgency: DEMO_AI_RESULT.urgency,
          peopleCount: DEMO_AI_RESULT.peopleCount,
          required: { ...DEMO_AI_RESULT.required },
          override: null,
        },
        planBeds: { ...s.beds },
        log: appendLog(s.log, [
          ["AI", "Analysis completed: building collapse, critical urgency."],
          ["System", "Priority computed and recommendation created."],
        ]),
      };
    }

    case "TOGGLE_AI_FAILURE": {
      if (s.status !== "PENDING_REVIEW") return s;
      if (s.aiOutcome === "ok") {
        return {
          ...s,
          aiOutcome: "failed",
          triage: {
            ...s.triage,
            hazards: [],
            riskFlags: [],
            urgency: null,
            required: fallbackResources([]),
            override: null,
          },
          conflict: s.conflict.status === "hit" ? { ...s.conflict, status: "armed" } : s.conflict,
          log: appendLog(s.log, [
            ["Authority", "Simulated AI failure; manual review. Plan recalculated."],
          ]),
        };
      }
      return {
        ...s,
        aiOutcome: "ok",
        triage: {
          ...s.triage,
          hazards: [...DEMO_AI_RESULT.hazards],
          riskFlags: [...DEMO_AI_RESULT.riskFlags],
          urgency: DEMO_AI_RESULT.urgency,
          required: { ...DEMO_AI_RESULT.required },
          override: null,
        },
        conflict: s.conflict.status === "hit" ? { ...s.conflict, status: "armed" } : s.conflict,
        log: appendLog(s.log, [
          ["Authority", "AI analysis retried successfully. Plan recalculated."],
        ]),
      };
    }

    case "EDIT_TRIAGE": {
      if (s.status !== "PENDING_REVIEW") return s;
      const nextHazards = a.patch.hazards ?? s.triage.hazards;
      let nextRequired = s.triage.required;
      if (a.patch.required !== undefined) {
        nextRequired = clampCounts(a.patch.required);
      } else if (s.aiOutcome === "failed" && a.patch.hazards !== undefined) {
        nextRequired = fallbackResources(nextHazards);
      }

      const nextTriage: Triage = {
        hazards: nextHazards,
        riskFlags: a.patch.riskFlags ?? s.triage.riskFlags,
        urgency: a.patch.urgency !== undefined ? a.patch.urgency : s.triage.urgency,
        peopleCount:
          a.patch.peopleCount !== undefined ? a.patch.peopleCount : s.triage.peopleCount,
        required: nextRequired,
        override: a.patch.override !== undefined ? a.patch.override : s.triage.override,
      };

      let logText = "Triage updated.";
      if (a.patch.override !== undefined) {
        logText = a.patch.override
          ? `Priority overridden to ${formatLabel(a.patch.override.level)}.`
          : "Override removed.";
      } else if (a.patch.hazards !== undefined) {
        logText = "Hazards edited.";
      } else if (a.patch.urgency !== undefined) {
        logText = `Urgency set to ${formatLabel(a.patch.urgency ?? "MEDIUM")}.`;
      } else if (a.patch.riskFlags !== undefined) {
        logText = "Risk flags edited.";
      } else if (a.patch.peopleCount !== undefined) {
        logText =
          a.patch.peopleCount === null
            ? "People count marked unknown."
            : "People count edited.";
      } else if (a.patch.required !== undefined) {
        logText = "Resource counts updated.";
      }

      return {
        ...s,
        triage: nextTriage,
        conflict: s.conflict.status === "hit" ? { ...s.conflict, status: "armed" } : s.conflict,
        log: appendLog(s.log, [["Authority", `${logText} Plan recalculated.`]]),
      };
    }

    case "SET_BEDS": {
      const hospital = DEMO_HOSPITALS.find((h) => h.id === a.hospitalId);
      if (!hospital) return s;
      const clamped = Math.max(0, Math.min(hospital.totalBeds, Math.round(a.beds)));
      if (s.beds[a.hospitalId] === clamped) return s;

      const nextBeds = { ...s.beds, [a.hospitalId]: clamped };
      const nextPlanBeds = s.status === "PENDING_REVIEW" ? s.planBeds : { ...nextBeds };

      return {
        ...s,
        beds: nextBeds,
        planBeds: nextPlanBeds,
        log: appendLog(s.log, [["Authority", `${hospital.name} beds set to ${clamped}.`]]),
      };
    }

    case "REFRESH_PLAN": {
      if (s.status !== "PENDING_REVIEW") return s;
      const hit = s.conflict.status === "hit" && s.conflict.unitId !== null;
      const nextTaken =
        hit && s.conflict.unitId && !s.takenUnitIds.includes(s.conflict.unitId)
          ? [...s.takenUnitIds, s.conflict.unitId]
          : s.takenUnitIds;

      return {
        ...s,
        planBeds: { ...s.beds },
        takenUnitIds: nextTaken,
        conflict: hit ? { ...s.conflict, status: "done" } : s.conflict,
        log: appendLog(s.log, [["Authority", "Plan refreshed."]]),
      };
    }

    case "ARM_CONFLICT": {
      if (s.status !== "PENDING_REVIEW") return s;
      if (s.conflict.status === "armed") {
        return {
          ...s,
          conflict: { status: "off", unitId: null },
        };
      }
      if (s.conflict.status !== "off") return s;
      const plan = selectDemoPlan(s);
      const firstAmb = plan.units.find((u) => u.type === "ambulance");
      if (!firstAmb) return s;
      return {
        ...s,
        conflict: { status: "armed", unitId: firstAmb.id },
      };
    }

    case "APPROVE": {
      if (s.status !== "PENDING_REVIEW") return s;
      if (s.conflict.status === "hit") return s;

      const plan = selectDemoPlan(s);
      if (plan.units.length === 0) return s;

      if (
        s.conflict.status === "armed" &&
        s.conflict.unitId &&
        plan.units.some((u) => u.id === s.conflict.unitId)
      ) {
        return {
          ...s,
          conflict: { ...s.conflict, status: "hit" },
          log: appendLog(s.log, [
            ["System", `Approval refused: ${s.conflict.unitId} unavailable. Nothing changed.`],
          ]),
        };
      }

      const ids = plan.units.map((u) => u.id);
      return {
        ...s,
        status: "DISPATCHED",
        conflict:
          s.conflict.status === "armed" ? { status: "off", unitId: null } : s.conflict,
        assignedUnitIds: ids,
        approvedPlan: plan,
        step: 6,
        reached: Math.max(s.reached, 6),
        log: appendLog(s.log, [
          ["Authority", "Incident approved."],
          ["System", `Units assigned: ${ids.join(", ")}.`],
        ]),
      };
    }

    case "REJECT": {
      if (s.status !== "PENDING_REVIEW") return s;
      const reason = a.reason.trim();
      if (!reason) return s;
      return {
        ...s,
        status: "REJECTED",
        rejectReason: reason,
        log: appendLog(s.log, [["Authority", `Report rejected: ${reason}.`]]),
      };
    }

    case "RELEASE_UNIT": {
      if (s.status !== "DISPATCHED") return s;
      if (s.assignedUnitIds.length <= 1) return s;
      if (!s.assignedUnitIds.includes(a.unitId)) return s;
      return {
        ...s,
        assignedUnitIds: s.assignedUnitIds.filter((id) => id !== a.unitId),
        log: appendLog(s.log, [
          ["Authority", `${a.unitId} released and available again (planned extension).`],
        ]),
      };
    }

    case "REPLACE_UNIT": {
      if (s.status !== "DISPATCHED") return s;
      if (!s.assignedUnitIds.includes(a.unitId)) return s;
      const oldUnit = DEMO_UNITS.find((u) => u.id === a.unitId);
      const newUnit = DEMO_UNITS.find((u) => u.id === a.withId);
      if (!oldUnit || !newUnit || oldUnit.type !== newUnit.type) return s;
      const blocked = new Set([...DEMO_BUSY_UNIT_IDS, ...s.takenUnitIds, ...s.assignedUnitIds]);
      if (blocked.has(a.withId)) return s;

      return {
        ...s,
        assignedUnitIds: s.assignedUnitIds.map((id) => (id === a.unitId ? a.withId : id)),
        log: appendLog(s.log, [
          ["Authority", `${a.unitId} replaced by ${a.withId} (planned extension).`],
        ]),
      };
    }

    case "ADD_UNIT": {
      if (s.status !== "DISPATCHED") return s;
      const unit = DEMO_UNITS.find((u) => u.id === a.unitId);
      if (!unit) return s;
      const blocked = new Set([...DEMO_BUSY_UNIT_IDS, ...s.takenUnitIds, ...s.assignedUnitIds]);
      if (blocked.has(a.unitId)) return s;

      return {
        ...s,
        assignedUnitIds: [...s.assignedUnitIds, a.unitId],
        log: appendLog(s.log, [
          ["Authority", `${a.unitId} added to the incident (planned extension).`],
        ]),
      };
    }

    case "RESOLVE": {
      if (s.status !== "DISPATCHED") return s;
      const note = a.note.trim();
      if (!note) return s;
      const released = s.assignedUnitIds.join(", ");
      return {
        ...s,
        status: "RESOLVED",
        assignedUnitIds: [],
        resolutionNote: note,
        log: appendLog(s.log, [
          ["Authority", `Incident resolved: ${note}.`],
          ["System", `Released: ${released}.`],
        ]),
      };
    }

    default:
      return s;
  }
}
