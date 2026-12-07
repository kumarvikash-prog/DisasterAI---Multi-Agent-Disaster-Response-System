import { useCallback, useEffect, useReducer, useState } from "react";
import { Link } from "react-router-dom";
import {
  ConfirmDialog,
  type DialogRequest,
} from "../features/demo/components/ConfirmDialog";
import { DemoHeader } from "../features/demo/components/DemoHeader";
import { Faq } from "../features/demo/components/Faq";
import { FeatureGuide } from "../features/demo/components/FeatureGuide";
import { GuideCard } from "../features/demo/components/GuideCard";
import { IncidentQueue } from "../features/demo/components/IncidentQueue";
import { SideBoard } from "../features/demo/components/SideBoard";
import { StepRail } from "../features/demo/components/StepRail";
import { SystemTree } from "../features/demo/components/SystemTree";
import { Timeline } from "../features/demo/components/Timeline";
import { AnalysisStep } from "../features/demo/components/steps/AnalysisStep";
import { ApprovalStep } from "../features/demo/components/steps/ApprovalStep";
import { HospitalStep } from "../features/demo/components/steps/HospitalStep";
import { ManageUnitsStep } from "../features/demo/components/steps/ManageUnitsStep";
import { PriorityStep } from "../features/demo/components/steps/PriorityStep";
import { ReportStep } from "../features/demo/components/steps/ReportStep";
import { ResolveStep } from "../features/demo/components/steps/ResolveStep";
import { ResourcesStep } from "../features/demo/components/steps/ResourcesStep";
import {
  demoReducer,
  initialDemoState,
  selectDemoIncidents,
  selectDemoPlan,
} from "../features/demo/engine/reducer";

const NEXT_LABELS = [
  "Start AI analysis",
  "Continue to priority",
  "Continue to resources",
  "Continue to hospital",
  "Continue to approval",
  "Manage units",
  "Continue to resolve",
  "",
] as const;

function getAutoStepConfig(
  step: number,
  status: string,
  resolutionNote: string,
): { delayMs: number; action: Parameters<ReturnType<typeof useReducer>[1]>[0] } | null {
  switch (step) {
    case 0:
      if (status === "SUBMITTED") {
        return { delayMs: 1800, action: { type: "START_ANALYSIS" } };
      }
      return { delayMs: 1800, action: { type: "GO_TO", step: 1 } };
    case 1:
      if (status === "PENDING_REVIEW") {
        return { delayMs: 2800, action: { type: "GO_TO", step: 2 } };
      }
      return null;
    case 2:
      return { delayMs: 2400, action: { type: "GO_TO", step: 3 } };
    case 3:
      return { delayMs: 2400, action: { type: "GO_TO", step: 4 } };
    case 4:
      return { delayMs: 2200, action: { type: "GO_TO", step: 5 } };
    case 5:
      if (status === "PENDING_REVIEW") {
        return { delayMs: 2000, action: { type: "APPROVE" } };
      }
      if (status === "DISPATCHED") {
        return { delayMs: 2400, action: { type: "GO_TO", step: 6 } };
      }
      if (status === "RESOLVED") {
        return { delayMs: 2000, action: { type: "GO_TO", step: 6 } };
      }
      return null;
    case 6:
      return { delayMs: 2200, action: { type: "GO_TO", step: 7 } };
    case 7:
      if (status === "DISPATCHED") {
        return { delayMs: 2000, action: { type: "RESOLVE", note: resolutionNote } };
      }
      if (status === "RESOLVED") {
        return { delayMs: 3600, action: { type: "RESET" } };
      }
      return null;
    default:
      return null;
  }
}

export function DemoAuthorityPage() {
  const [prefersReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [state, dispatch] = useReducer(demoReducer, undefined, initialDemoState);
  const [dialog, setDialog] = useState<DialogRequest | null>(null);
  const [autoPlay, setAutoPlay] = useState(() => !prefersReducedMotion);

  const manualDispatch = useCallback((action: Parameters<typeof dispatch>[0]) => {
    setAutoPlay(false);
    dispatch(action);
  }, []);

  const manualAskDialog = useCallback((req: DialogRequest | null) => {
    setAutoPlay(false);
    setDialog(req);
  }, []);

  useEffect(() => {
    if (state.status !== "ANALYZING") {
      return;
    }
    const timer = window.setTimeout(() => {
      dispatch({ type: "ANALYSIS_FINISHED" });
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [state.status]);

  const autoConfig =
    autoPlay && !prefersReducedMotion && dialog === null
      ? getAutoStepConfig(state.step, state.status, state.resolutionNote)
      : null;

  useEffect(() => {
    if (!autoPlay || prefersReducedMotion || dialog !== null) {
      return;
    }
    const cfg = getAutoStepConfig(state.step, state.status, state.resolutionNote);
    if (!cfg) {
      return;
    }
    const timer = window.setTimeout(() => {
      dispatch(cfg.action);
    }, cfg.delayMs);
    return () => window.clearTimeout(timer);
  }, [autoPlay, prefersReducedMotion, dialog, state.step, state.status, state.resolutionNote]);

  const plan = selectDemoPlan(state);
  const incidents = selectDemoIncidents(state);
  const dispatched = state.status === "DISPATCHED";
  const resolved = state.status === "RESOLVED";
  const rejected = state.status === "REJECTED";
  const isLockedNotice = (dispatched || resolved || rejected) && state.step >= 1 && state.step <= 3;

  const atStart = state.step === 0 || state.status === "ANALYZING";
  const showNext =
    state.step < 7 &&
    (state.step === 5 || state.step === 6 ? dispatched || resolved : true);
  const nextLabel =
    state.step === 0 && state.status !== "SUBMITTED"
      ? "Continue to analysis"
      : NEXT_LABELS[state.step];

  const handleReset = () => {
    setDialog(null);
    setAutoPlay(!prefersReducedMotion);
    dispatch({ type: "RESET" });
  };

  const handleConfirm = () => {
    if (!dialog) return;
    const current = dialog;
    setDialog(null);
    switch (current.kind) {
      case "approve":
        dispatch({ type: "APPROVE" });
        break;
      case "reject":
        dispatch({ type: "REJECT", reason: current.value ?? "" });
        break;
      case "release":
        if (current.value) dispatch({ type: "RELEASE_UNIT", unitId: current.value });
        break;
      case "swap":
        if (current.value && current.otherId) {
          dispatch({
            type: "REPLACE_UNIT",
            unitId: current.value,
            withId: current.otherId,
          });
        }
        break;
      case "add":
        if (current.value) dispatch({ type: "ADD_UNIT", unitId: current.value });
        break;
      case "resolve":
        dispatch({ type: "RESOLVE", note: current.value ?? state.resolutionNote });
        break;
    }
  };

  return (
    <div className="demo-root">
      <a className="landing-skip-link" href="#demo-main">
        Skip to main content
      </a>
      <DemoHeader onReset={handleReset} />

      <main id="demo-main" tabIndex={-1}>
        <div
          style={{
            maxWidth: 1320,
            margin: "0 auto",
            padding: "32px 24px 0",
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
            <StepRail
              step={state.step}
              reached={state.reached}
              status={state.status}
              onSelect={(index) => {
                setDialog(null);
                manualDispatch({ type: "GO_TO", step: index });
              }}
            />

            <div
              style={{
                flex: "999 1 700px",
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 20,
              }}
            >
              <GuideCard
                step={state.step}
                reached={state.reached}
                status={state.status}
                autoPlaying={autoPlay}
                autoDurationMs={autoConfig?.delayMs ?? (state.status === "ANALYZING" && autoPlay ? 1100 : 0)}
                reducedMotion={prefersReducedMotion}
                onToggleAutoPlay={() => setAutoPlay((prev) => !prev)}
              />

              <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
                <section
                  aria-label="Working panel"
                  onPointerDownCapture={() => {
                    if (autoPlay) {
                      setAutoPlay(false);
                    }
                  }}
                  onClickCapture={() => {
                    if (autoPlay) {
                      setAutoPlay(false);
                    }
                  }}
                  style={{
                    flex: "999 1 440px",
                    minWidth: 0,
                    background: "#FFFFFF",
                    border: "1px solid #DCE2EE",
                    borderRadius: 20,
                    padding: "clamp(18px, 3vw, 28px)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 20,
                  }}
                >
                  {isLockedNotice && (
                    <div
                      style={{
                        background: "#EEF1F9",
                        borderRadius: 10,
                        padding: "12px 16px",
                        fontSize: 14,
                        lineHeight: 1.5,
                      }}
                    >
                      Read-only: triage can change only while the incident is pending review.
                    </div>
                  )}

                  {state.step === 0 && <ReportStep animate={state.reached > 0} />}
                  {state.step === 1 && <AnalysisStep state={state} dispatch={manualDispatch} />}
                  {state.step === 2 && <PriorityStep state={state} dispatch={manualDispatch} />}
                  {state.step === 3 && (
                    <ResourcesStep state={state} plan={plan} dispatch={manualDispatch} />
                  )}
                  {state.step === 4 && (
                    <HospitalStep state={state} plan={plan} dispatch={manualDispatch} />
                  )}
                  {state.step === 5 && (
                    <ApprovalStep
                      state={state}
                      plan={plan}
                      dispatch={manualDispatch}
                      onAskDialog={manualAskDialog}
                      onReset={handleReset}
                    />
                  )}
                  {state.step === 6 && (
                    <ManageUnitsStep state={state} onAskDialog={manualAskDialog} />
                  )}
                  {state.step === 7 && (
                    <ResolveStep
                      state={state}
                      onAskDialog={manualAskDialog}
                      onReset={handleReset}
                    />
                  )}

                  {dialog && (
                    <ConfirmDialog
                      dialog={dialog}
                      onConfirm={handleConfirm}
                      onCancel={() => setDialog(null)}
                    />
                  )}

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 10,
                      flexWrap: "wrap",
                      borderTop: "1px solid #E6EAF3",
                      paddingTop: 18,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDialog(null);
                        manualDispatch({ type: "GO_TO", step: Math.max(0, state.step - 1) });
                      }}
                      disabled={atStart}
                      style={{
                        minHeight: 46,
                        padding: "0 20px",
                        borderRadius: 10,
                        border: `1.5px solid ${state.step === 0 ? "#C9D1E2" : "#0F1A33"}`,
                        background: "#FFFFFF",
                        color: state.step === 0 ? "#5C6784" : "#0F1A33",
                        fontSize: 15,
                      }}
                    >
                      Back
                    </button>
                    {showNext && (
                      <button
                        type="button"
                        onClick={() => {
                          setDialog(null);
                          if (state.step === 0 && state.status === "SUBMITTED") {
                            manualDispatch({ type: "START_ANALYSIS" });
                          } else {
                            manualDispatch({ type: "GO_TO", step: Math.min(7, state.step + 1) });
                          }
                        }}
                        disabled={state.status === "ANALYZING"}
                        style={{
                          minHeight: 46,
                          padding: "0 24px",
                          borderRadius: 10,
                          border: 0,
                          background: "#2F49D1",
                          color: "#FFFFFF",
                          fontSize: 15,
                          fontWeight: 600,
                        }}
                      >
                        {nextLabel}
                      </button>
                    )}
                  </div>
                </section>

                <SideBoard state={state} plan={plan} />
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
            <IncidentQueue incidents={incidents} />
            <Timeline log={state.log} />
          </div>
        </div>

        <div
          aria-hidden="true"
          className="pipe-in"
          style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}
        >
          <svg viewBox="0 0 1000 120" width="100%" height="120" preserveAspectRatio="none" fill="none">
            <path
              className="pipe-draw"
              pathLength={1}
              d="M760 0V30Q760 60 730 60H270Q240 60 240 90V120"
              stroke="#46526B"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <path
              className="pipe-flow"
              d="M760 0V30Q760 60 730 60H270Q240 60 240 90V120"
              stroke="#2F49D1"
              strokeWidth="2.5"
              strokeDasharray="8 16"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <SystemTree step={state.step} aiFailed={state.aiOutcome === "failed"} rejected={rejected} />

        <div
          aria-hidden="true"
          className="pipe-in"
          style={{ maxWidth: 1100, margin: "0 auto", padding: "0 24px" }}
        >
          <svg viewBox="0 0 1000 120" width="100%" height="120" preserveAspectRatio="none" fill="none">
            <path
              className="pipe-draw"
              pathLength={1}
              d="M240 0V30Q240 60 270 60H610Q640 60 640 90V120"
              stroke="#46526B"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <path
              className="pipe-flow"
              d="M240 0V30Q240 60 270 60H610Q640 60 640 90V120"
              stroke="#2F49D1"
              strokeWidth="2.5"
              strokeDasharray="8 16"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <FeatureGuide />
        <Faq />
      </main>

      <footer style={{ background: "#0F1A33", color: "#C5CDE3" }}>
        <div
          style={{
            maxWidth: 1100,
            margin: "0 auto",
            padding: "36px 24px",
            display: "flex",
            flexWrap: "wrap",
            gap: "16px 40px",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 13,
            lineHeight: 1.6,
          }}
        >
          <span style={{ fontSize: 17, fontWeight: 600, color: "#FFFFFF" }}>DisasterAI</span>
          <span>
            Public demo with synthetic incidents, units and hospitals. Not an emergency service. In
            India, call 112.
          </span>
          <Link
            to="/"
            style={{
              color: "#FFFFFF",
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
            }}
          >
            Back to overview
          </Link>
        </div>
      </footer>
    </div>
  );
}
