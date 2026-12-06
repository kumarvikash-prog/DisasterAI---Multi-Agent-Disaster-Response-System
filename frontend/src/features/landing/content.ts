export const RIDGE_PATH =
  "M-20 80 C90 60 130 10 210 38 S330 120 420 92 520 30 610 52 720 118 830 96 940 12 1040 40 1150 110 1250 84 1380 40 1460 62";

export const HERO_RIDGE_OFFSETS: ReadonlyArray<{ y: number; x?: number }> = [
  { y: 0 },
  { y: 34, x: -18 },
  { y: 70, x: -40 },
  { y: 130, x: 14 },
  { y: 168, x: 30 },
  { y: 230, x: -12 },
  { y: 266, x: -34 },
  { y: 338, x: 10 },
  { y: 372, x: 26 },
  { y: 440, x: -16 },
  { y: 480, x: -30 },
  { y: 548, x: 8 },
  { y: 584, x: 22 },
];

export const CLOSING_RIDGE_OFFSETS: ReadonlyArray<{ y: number; x?: number }> = [
  { y: 40 },
  { y: 84, x: -30 },
  { y: 150, x: 20 },
  { y: 212, x: -24 },
  { y: 300, x: 12 },
  { y: 380, x: -40 },
  { y: 470, x: 26 },
];

export const NAV_LINKS: ReadonlyArray<{ label: string; href: string }> = [
  { label: "Workflow", href: "#workflow" },
  { label: "Priority", href: "#priority" },
  { label: "Safeguards", href: "#safeguards" },
];

export const HERO_COPY = {
  tagline: "Disaster response coordination, built around human approval",
  headlineLead: "From first report to dispatch, ",
  headlineAccent: "with a person in charge.",
  lead: "DisasterAI turns a citizen's free-text emergency report into a structured incident, scores its priority, proposes the nearest units and a hospital, then waits for an authority to approve.",
  demoCta: "Explore the authority demo",
  followCta: "Follow one incident",
  noteWithDemo:
    "The demo needs no sign-in, uses synthetic incidents and dispatches nothing. This site is not an emergency service. In an emergency in India, call 112.",
  noteWithoutDemo:
    "This page uses a synthetic incident and dispatches nothing. This site is not an emergency service. In an emergency in India, call 112.",
} as const;

export const INCIDENT_RUN_COPY = {
  mapAriaLabel:
    "Synthetic map: incident near a railway station, with straight lines to two ambulances 0.6 kilometres away and a rescue team 1.3 kilometres away",
  scenarioLabel: "Synthetic scenario",
  scenarioTitle: "Building collapse, 15 people trapped",
  awaitingChip: "Awaiting human approval",
  dispatchedChip: "Dispatched (simulated)",
  approveButton: "Approve dispatch",
  resetButton: "Start over",
  ambNoteAwaiting: "about 1 min, straight line",
  ambNoteDispatched: "en route, about 1 min (estimated)",
} as const;

export interface WorkflowRow {
  k: string;
  v: string;
}

export interface WorkflowStep {
  short: string;
  actor: string;
  who: string;
  title: string;
  desc: string;
  rows: WorkflowRow[];
}

export const WORKFLOW_STEPS: ReadonlyArray<WorkflowStep> = [
  {
    short: "Report",
    actor: "Citizen",
    who: "Done by the citizen",
    title: "A citizen describes it",
    desc: "Free text, an optional head count and a location. A repeated tap on submit still creates only one incident.",
    rows: [
      {
        k: "description",
        v: "Building collapsed near the railway station, around 15 people trapped, ambulance needed urgently.",
      },
      { k: "people", v: "15" },
      { k: "location", v: "23.2672, 77.4125" },
      { k: "status", v: "SUBMITTED" },
    ],
  },
  {
    short: "Analysis",
    actor: "AI",
    who: "Done by one language model call",
    title: "The text becomes structure",
    desc: "The model proposes hazards, urgency and risk flags. Anything outside the schema is rejected.",
    rows: [
      { k: "hazards", v: "BUILDING_COLLAPSE" },
      { k: "urgency", v: "CRITICAL" },
      { k: "risk flags", v: "TRAPPED_PEOPLE, INJURIES" },
      { k: "status", v: "ANALYZING" },
    ],
  },
  {
    short: "Priority",
    actor: "Rules",
    who: "Done by fixed rules",
    title: "A score anyone can check",
    desc: "A deterministic formula weighs hazard, people, urgency and risk. The same inputs always give the same score.",
    rows: [
      { k: "score", v: "81 / 100" },
      { k: "level", v: "CRITICAL" },
      { k: "threshold", v: "75 and above" },
    ],
  },
  {
    short: "Resources",
    actor: "Rules",
    who: "Done by fixed rules",
    title: "Nearest available units",
    desc: "Suggested counts are checked against safety floors, then matched to the closest free units.",
    rows: [
      { k: "ambulances", v: "AMB-07, AMB-08 · 0.6 km" },
      { k: "rescue team", v: "RT-01 · 1.3 km" },
      { k: "ETA", v: "estimated, straight line" },
      { k: "shortfall", v: "none" },
    ],
  },
  {
    short: "Hospital",
    actor: "Rules",
    who: "Done by fixed rules",
    title: "A hospital with room",
    desc: "When an ambulance is requested, the planner picks the nearest hospital with at least one free bed.",
    rows: [
      { k: "hospital", v: "Railway District Hospital" },
      { k: "distance", v: "0.6 km" },
      { k: "beds free", v: "30 of 100" },
    ],
  },
  {
    short: "Approval",
    actor: "Authority",
    who: "Done by a person",
    title: "The authority decides",
    desc: "Edit the head count, hazards or unit numbers and the plan recalculates. Approve it, or reject the report with a reason.",
    rows: [
      { k: "status", v: "PENDING_REVIEW" },
      { k: "actions", v: "edit, approve, reject" },
      { k: "guard", v: "stale versions are refused" },
    ],
  },
  {
    short: "Dispatch",
    actor: "System",
    who: "Done by the system after approval",
    title: "All units, or no change",
    desc: "Assignments are written in a single transaction. The citizen now sees the report as dispatched.",
    rows: [
      { k: "status", v: "DISPATCHED" },
      { k: "units", v: "3 marked ASSIGNED" },
      { k: "citizen sees", v: "Dispatched" },
    ],
  },
  {
    short: "Resolved",
    actor: "Authority",
    who: "Done by a person",
    title: "Close it and free the units",
    desc: "Resolving releases every assigned unit and leaves a timeline of who did what, and when.",
    rows: [
      { k: "status", v: "RESOLVED" },
      { k: "units", v: "back to AVAILABLE" },
      { k: "record", v: "append-only audit log" },
    ],
  },
];

export const ALLOCATION_ROWS: ReadonlyArray<{
  unit: string;
  type: string;
  distance: string;
  eta: string;
}> = [
  { unit: "AMB-07", type: "Ambulance", distance: "0.6 km", eta: "1 min" },
  { unit: "AMB-08", type: "Ambulance", distance: "0.6 km", eta: "1 min" },
  { unit: "RT-01", type: "Rescue team", distance: "1.3 km", eta: "2 min" },
];

export const ALLOCATION_HOSPITAL = {
  name: "Railway District Hospital",
  summary: "0.6 km · 30 beds free · ICU 4",
} as const;

export const FOOTER_LINKS = {
  onThisPage: [
    { label: "Workflow", href: "#workflow" },
    { label: "Priority scoring", href: "#priority" },
    { label: "Safeguards", href: "#safeguards" },
  ],
  tryIt: {
    demo: { label: "Authority demo", to: "/demo/authority" },
    top: { label: "Back to the top", href: "#top" },
  },
} as const;

export interface ProjectLinks {
  repoUrl?: string;
  contactUrl?: string;
}

export const PROJECT_LINKS: ProjectLinks = {};
