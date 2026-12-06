import type { DemoStatus } from "./engine/reducer";

export const DEMO_RIDGE_PATH =
  "M-20 50C90 30 130 -10 210 18S330 90 420 62 520 10 610 32 720 98 830 76 940 -2 1040 20 1150 90 1250 64 1380 20 1460 42";

export const DEMO_RIDGE_OFFSETS: ReadonlyArray<{ y?: number; x?: number }> = [
  {},
  { y: 36, x: -24 },
  { y: 92, x: 18 },
  { y: 128, x: 34 },
  { y: 188, x: -16 },
  { y: 224, x: -32 },
  { y: 268, x: 12 },
];

export interface GuideStepCopy {
  title: string;
  see: string;
  system: string;
  can: string;
}

export const GUIDE_STEPS: ReadonlyArray<GuideStepCopy> = [
  {
    title: "A citizen report arrives",
    see: "The raw report exactly as the citizen typed it, with head count, coordinates and landmark.",
    system: "The report and a new incident are saved together. Status is Submitted and the timeline starts.",
    can: "Read it. Then start the analysis. In the real system this begins automatically.",
  },
  {
    title: "The AI reads the report",
    see: "A short summary, hazards, urgency and risk flags that the model suggested.",
    system: "One language model call returns a structured answer that is checked against a strict schema.",
    can: "Correct any hazard, urgency or flag. You can also simulate an AI failure to see the manual path.",
  },
  {
    title: "The priority is scored",
    see: "A score out of 100, the level, and how many points each factor added.",
    system: "A fixed formula: hazard 35, people 30, urgency 25, risk flags 10. No model is involved.",
    can: "Change the head count or mark it unknown. Override the level if you record a reason.",
  },
  {
    title: "Units are matched",
    see: "How many of each unit are requested, and which specific units would go.",
    system: "The planner takes the nearest available units by straight-line distance. Nothing is reserved yet.",
    can: "Raise or lower any count. Ask for more than exist and watch the shortfall warning.",
  },
  {
    title: "A hospital is chosen",
    see: "The destination hospital and every hospital with its distance and free beds.",
    system: "If an ambulance is requested, the nearest hospital with at least one free bed is picked.",
    can: "Update bed counts. Mark the chosen hospital full, then refresh the plan.",
  },
  {
    title: "You approve or reject",
    see: "A one-glance summary of exactly what will be sent and where.",
    system: "On approval the incident and units are locked, checked again and assigned in one transaction.",
    can: "Approve, reject with a reason, or simulate another approval taking your ambulance first.",
  },
  {
    title: "Manage the dispatched units",
    see: "The units now assigned, the live resource pool and solid lines on the map.",
    system: "Assigned units cannot be offered to any other incident until they are released.",
    can: "Release, replace or add a unit. Every change asks you to confirm. This is a planned extension.",
  },
  {
    title: "Resolve the incident",
    see: "What will be freed, and a note describing the outcome.",
    system: "The incident closes, every assignment is released and the units become available.",
    can: "Choose a note and resolve. Then reset and try a different path.",
  },
];

export const RAIL_STEPS: ReadonlyArray<{ title: string; sub: string; icon: string }> = [
  { title: "Report", sub: "Citizen sends it", icon: "M5 4h14v12H9l-4 4zM8 8h8M8 12h5" },
  { title: "AI analysis", sub: "Text to structure", icon: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4 4" },
  { title: "Priority", sub: "Fixed formula", icon: "M4 18a8 8 0 1 1 16 0M12 16l4-5" },
  { title: "Resources", sub: "Nearest units", icon: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19v-1M17 19v-1" },
  { title: "Hospital", sub: "Free beds", icon: "M5 21V4h14v17M3 21h18M12 7v6M9 10h6" },
  { title: "Approval", sub: "Your decision", icon: "M5 12l5 5 9-10" },
  { title: "Manage units", sub: "After dispatch", icon: "M4 8h13l-3-3M20 16H7l3 3" },
  { title: "Resolve", sub: "Release and close", icon: "M6 21V4M6 5h12l-3 4 3 4H6" },
];

export const STATUS_BADGE_COLORS: Record<DemoStatus, { bg: string; fg: string }> = {
  SUBMITTED: { bg: "#FFFFFF", fg: "#0F1A33" },
  ANALYZING: { bg: "#DDEFFA", fg: "#0F1A33" },
  PENDING_REVIEW: { bg: "#F9E0B8", fg: "#0F1A33" },
  DISPATCHED: { bg: "#AFC0FF", fg: "#0F1A33" },
  RESOLVED: { bg: "#BFE8CF", fg: "#0F1A33" },
  REJECTED: { bg: "#FDECEA", fg: "#8A1B12" },
};

export function mapCitizenView(
  status: DemoStatus,
  rejectReason: string,
): { title: string; note: string } {
  switch (status) {
    case "RESOLVED":
      return { title: "Resolved", note: "The authority has closed your report." };
    case "DISPATCHED":
      return { title: "Dispatched", note: "Help has been assigned to your report." };
    case "REJECTED":
      return {
        title: "Not Confirmed",
        note: `Your report could not be confirmed: ${rejectReason}.`,
      };
    default:
      return { title: "Under Review", note: "Your report has been received." };
  }
}

export interface SystemNodeSpec {
  id: string;
  x: number;
  y: number;
  label: string;
  sub: string;
}

export const SYSTEM_NODES: ReadonlyArray<SystemNodeSpec> = [
  { id: "report", x: 380, y: 24, label: "Citizen report", sub: "web form" },
  { id: "record", x: 380, y: 112, label: "Incident record", sub: "API and database" },
  { id: "ai", x: 380, y: 202, label: "AI analysis", sub: "one LLM call" },
  { id: "manual", x: 680, y: 202, label: "Manual review", sub: "if the AI fails" },
  { id: "priority", x: 380, y: 290, label: "Priority rules", sub: "pure function" },
  { id: "alloc", x: 380, y: 378, label: "Allocation planner", sub: "pure function" },
  { id: "units", x: 80, y: 466, label: "Response units", sub: "availability" },
  { id: "hosp", x: 680, y: 466, label: "Hospitals", sub: "bed capacity" },
  { id: "approval", x: 380, y: 554, label: "Authority approval", sub: "human decision" },
  { id: "reject", x: 680, y: 554, label: "Rejected", sub: "with a reason" },
  { id: "dispatch", x: 380, y: 642, label: "Dispatch", sub: "one transaction" },
  { id: "audit", x: 80, y: 642, label: "Audit log", sub: "append-only" },
  { id: "resolve", x: 380, y: 730, label: "Resolve", sub: "release units" },
  { id: "citizen", x: 680, y: 730, label: "Citizen status", sub: "checked by polling" },
];

export function activeSystemNodes(
  step: number,
  aiFailed: boolean,
  rejected: boolean,
): string[] {
  switch (step) {
    case 0:
      return ["report", "record"];
    case 1:
      return aiFailed ? ["ai", "manual"] : ["ai"];
    case 2:
      return ["priority"];
    case 3:
      return ["alloc", "units"];
    case 4:
      return ["alloc", "hosp"];
    case 5:
      return rejected ? ["approval", "reject", "citizen"] : ["approval"];
    case 6:
      return ["dispatch", "units", "audit", "citizen"];
    default:
      return ["resolve", "units", "audit", "citizen"];
  }
}

export interface FeatureGuideEntry {
  title: string;
  tag: "Core" | "Planned extension" | "Safeguard";
  what: string;
  when: string;
  effect: string;
}

export const FEATURE_GUIDE: ReadonlyArray<FeatureGuideEntry> = [
  {
    title: "Review a report",
    tag: "Core",
    what: "Open any incident to read the original report next to the AI suggestion.",
    when: "any time.",
    effect: "nothing.",
  },
  {
    title: "Correct the analysis",
    tag: "Core",
    what: "Edit people, hazards, urgency, risk flags and unit counts.",
    when: "while pending review.",
    effect: "score and plan are recalculated and recorded.",
  },
  {
    title: "Override priority",
    tag: "Core",
    what: "Set a different level when you know something the formula does not.",
    when: "while pending review, with a reason.",
    effect: "the effective level; the computed score stays visible.",
  },
  {
    title: "Maintain hospital beds",
    tag: "Core",
    what: "Keep free bed counts current for each hospital.",
    when: "any time.",
    effect: "capacity; refresh a plan to apply it.",
  },
  {
    title: "Approve or reject",
    tag: "Core",
    what: "Send the planned units, including a partial set, or decline the report.",
    when: "while pending review.",
    effect: "incident status, unit assignments and what the citizen sees.",
  },
  {
    title: "Release, replace or add units",
    tag: "Planned extension",
    what: "Adjust who is on the incident after it has been approved.",
    when: "while dispatched, with confirmation.",
    effect: "assignments and the resource pool.",
  },
  {
    title: "Resolve",
    tag: "Core",
    what: "Close the incident with an outcome note.",
    when: "while dispatched.",
    effect: "all units are released and the timeline is completed.",
  },
  {
    title: "Recover from failures",
    tag: "Safeguard",
    what: "Retry a failed analysis, or refresh a plan after another approval takes a unit.",
    when: "when the problem appears.",
    effect: "nothing is half done.",
  },
];

export const FAQ_ITEMS: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: "Is anything really dispatched?",
    a: "No. Every incident, unit and hospital here is synthetic, and your actions stay in this browser tab.",
  },
  {
    q: "Can the AI dispatch units on its own?",
    a: "No. It only suggests hazards, urgency, flags, unit counts and a summary. A person approves every dispatch.",
  },
  {
    q: "Why are controls locked after approval?",
    a: "Triage can change only while an incident is pending review, so what was approved stays on record.",
  },
  {
    q: "How accurate are the arrival times?",
    a: "They are estimates from straight-line distance at a fixed speed. Road routing is planned for a later phase.",
  },
];
