export type AdvisorPhase = 0 | 1 | 2 | 3 | 4;

export interface AdvisorState {
  phase: AdvisorPhase;
  tried: number;
  tryNote: boolean;
}

export type AdvisorAction = { type: "NEXT" } | { type: "TRY" } | { type: "RESET" };

export interface AdvisorView {
  b1: string;
  b2: string;
  b3: string;
  b4: string;
  b5: string;
  c1: 0 | 1;
  c2: 0 | 1;
  c3: 0 | 1;
  c4: 0 | 1;
  hlBg: string;
  showSuggestion: boolean;
  ticksFilled: boolean;
  tkFill: string;
  tkLine: string;
  tkOff: 0 | 1;
  chip: string;
  chipBg: string;
  chipNote: string;
  unlocked: boolean;
  unitsText: string;
  tryClass: "" | "try-a" | "try-b";
  wallText: string;
  wallColor: string;
  msg: string;
  msgBorderColor: string;
  goLabel: string;
  goBg: string;
  goFg: string;
  callOn: boolean;
}

const PHASE_LABELS: Record<AdvisorPhase, string> = {
  0: "Follow the AI's advice",
  1: "Check its output",
  2: "Send it to the authority",
  3: "Approve dispatch",
  4: "Start over",
};

const PHASE_MESSAGES: Record<AdvisorPhase, string> = {
  0: "Nothing has happened yet. Follow the AI's advice, or make it try to dispatch on its own.",
  1: "The AI read the report and suggested hazards, urgency, risk flags and unit counts. It stopped there.",
  2: "Its answer was checked: it fits the schema, the counts are within range and the report text was treated as data.",
  3: "The suggestion is waiting in the authority's queue. Nothing has been sent and no unit has moved.",
  4: "A person approved it. Only now are units assigned, in this simulation.",
};

const TRY_MESSAGE =
  "The AI tried to dispatch directly and was stopped. It has no way to write to the database or choose a specific unit.";

export function initialAdvisorState(): AdvisorState {
  return { phase: 0, tried: 0, tryNote: false };
}

export function advisorReducer(state: AdvisorState, action: AdvisorAction): AdvisorState {
  switch (action.type) {
    case "NEXT": {
      if (state.phase === 4) {
        return initialAdvisorState();
      }
      return {
        phase: (state.phase + 1) as AdvisorPhase,
        tried: state.tried,
        tryNote: false,
      };
    }
    case "TRY":
      return {
        phase: state.phase,
        tried: state.tried + 1,
        tryNote: true,
      };
    case "RESET":
      return initialAdvisorState();
  }
}

export function advisorView(state: AdvisorState): AdvisorView {
  const { phase, tried, tryNote } = state;

  const showSuggestion = phase >= 1;
  const ticksFilled = phase >= 2;
  const unlocked = phase === 4;

  const tryClass: AdvisorView["tryClass"] =
    tried === 0 ? "" : tried % 2 === 1 ? "try-a" : "try-b";

  let chip = "Nothing to review";
  let chipBg = "#E6EAF3";
  let chipNote = "Waits for a suggestion to arrive.";
  if (phase === 3) {
    chip = "Awaiting approval";
    chipBg = "#F9E0B8";
    chipNote = "Nothing is sent until you decide.";
  } else if (phase === 4) {
    chip = "Approved by a person";
    chipBg = "#DDEFFA";
    chipNote = "The decision is written to the audit log.";
  }

  return {
    b1: phase === 0 ? "#2F49D1" : "#DCE2EE",
    b2: phase === 1 ? "#2F49D1" : "#DCE2EE",
    b3: phase === 2 ? "#2F49D1" : "#DCE2EE",
    b4: phase === 3 ? "#E8A33D" : "#DCE2EE",
    b5: phase === 4 ? "#2F49D1" : "#DCE2EE",
    c1: phase >= 1 ? 1 : 0,
    c2: phase >= 2 ? 1 : 0,
    c3: phase >= 3 ? 1 : 0,
    c4: phase >= 4 ? 1 : 0,
    hlBg: showSuggestion ? "#DDEFFA" : "transparent",
    showSuggestion,
    ticksFilled,
    tkFill: ticksFilled ? "#2F49D1" : "#FFFFFF",
    tkLine: ticksFilled ? "#2F49D1" : "#9AA6C4",
    tkOff: ticksFilled ? 0 : 1,
    chip,
    chipBg,
    chipNote,
    unlocked,
    unitsText: unlocked
      ? "AMB-07, AMB-08 and RT-01 assigned (simulated)"
      : "Locked until a person approves",
    tryClass,
    wallText: tried > 0 ? "Blocked: no write access" : "No write access",
    wallColor: tried > 0 ? "#B42318" : "#46526B",
    msg: tryNote ? TRY_MESSAGE : PHASE_MESSAGES[phase],
    msgBorderColor: tryNote ? "#B42318" : phase === 3 ? "#E8A33D" : "#2F49D1",
    goLabel: PHASE_LABELS[phase],
    goBg: phase === 4 ? "#FFFFFF" : "#0F1A33",
    goFg: phase === 4 ? "#0F1A33" : "#FFFFFF",
    callOn: phase === 3,
  };
}
