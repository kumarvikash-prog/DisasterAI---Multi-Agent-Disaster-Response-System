import { useState } from "react";
import { RESOURCE_ORDER, type Plan } from "../../../../shared/domain/allocation";
import type { DialogRequest } from "../ConfirmDialog";
import {
  selectDemoPriority,
  type DemoAction,
  type DemoState,
} from "../../engine/reducer";
import { DEMO_INCIDENT_CODE } from "../../engine/scenario";

const REJECT_REASONS = [
  "Duplicate report",
  "Could not be verified",
  "Not an emergency",
] as const;

export function ApprovalStep({
  state,
  plan,
  dispatch,
  onAskDialog,
  onReset,
}: {
  state: DemoState;
  plan: Plan;
  dispatch: (action: DemoAction) => void;
  onAskDialog: (dialog: DialogRequest) => void;
  onReset: () => void;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);

  const pending = state.status === "PENDING_REVIEW";
  const wasApproved = state.status === "DISPATCHED" || state.status === "RESOLVED";
  const rejected = state.status === "REJECTED";

  const priority = selectDemoPriority(state);
  const requested = RESOURCE_ORDER.reduce(
    (sum, k) => sum + state.triage.required[k],
    0,
  );
  const total = plan.units.length;
  const approveSummary =
    total === 0
      ? "No units in the plan"
      : total < requested
        ? `Dispatch ${total} of ${requested} requested units`
        : `Dispatch ${total} ${total === 1 ? "unit" : "units"}`;

  const planList = total > 0 ? plan.units.map((u) => u.id).join(", ") : "none";
  const hospitalName = plan.hospital
    ? plan.hospital.name
    : state.triage.required.ambulance > 0
      ? "No hospital has a free bed"
      : "Not needed: no ambulance requested";

  const cannotApprove = !pending || total === 0 || state.conflict.status === "hit";
  const firstAmb = plan.units.find((u) => u.type === "ambulance");
  const canSimConflict =
    Boolean(firstAmb) && (state.conflict.status === "off" || state.conflict.status === "armed");

  return (
    <div className="enter" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {pending && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              background: "#F9E0B8",
              borderRadius: 14,
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600 }}>WAITING FOR YOUR DECISION</div>
            <div style={{ fontSize: 22, fontWeight: 600 }}>{approveSummary}</div>
            <div style={{ fontSize: 14, lineHeight: 1.6 }}>
              Priority {priority.score} ({priority.effectiveLevel}) · Units: {planList}
              <br />
              Hospital: {hospitalName}
            </div>
          </div>

          {state.conflict.status === "hit" && (
            <div
              role="alert"
              className="enter"
              style={{
                background: "#FDECEA",
                border: "1.5px solid #B42318",
                borderRadius: 14,
                padding: 18,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                lineHeight: 1.6,
              }}
            >
              <div>
                <strong>Not dispatched: {state.conflict.unitId} was just assigned elsewhere.</strong>
                <br />
                Another approval (INC-000122) took it first. Nothing was changed on your incident.{" "}
                <span className="landing-mono" style={{ fontSize: 12 }}>
                  409 UNITS_UNAVAILABLE
                </span>
              </div>
              <button
                type="button"
                onClick={() => dispatch({ type: "REFRESH_PLAN" })}
                style={{
                  alignSelf: "flex-start",
                  minHeight: 44,
                  padding: "0 18px",
                  borderRadius: 8,
                  border: 0,
                  background: "#B42318",
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 500,
                }}
              >
                Refresh plan
              </button>
            </div>
          )}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              onClick={() => {
                setRejectOpen(false);
                onAskDialog({
                  kind: "approve",
                  title: `${approveSummary} to ${DEMO_INCIDENT_CODE}?`,
                  body: `${planList}. Destination: ${hospitalName}.`,
                  confirmLabel: "Confirm dispatch",
                });
              }}
              disabled={cannotApprove}
              style={{
                minHeight: 54,
                padding: "0 24px",
                borderRadius: 10,
                border: 0,
                background: cannotApprove ? "#6B7593" : "#2F49D1",
                color: "#FFFFFF",
                fontSize: 16,
                fontWeight: 600,
              }}
            >
              Approve and dispatch
            </button>
            <button
              type="button"
              onClick={() => setRejectOpen((prev) => !prev)}
              style={{
                minHeight: 54,
                padding: "0 20px",
                borderRadius: 10,
                border: "1.5px solid #B42318",
                background: "#FFFFFF",
                color: "#B42318",
                fontSize: 15,
                fontWeight: 500,
              }}
            >
              Reject report
            </button>
          </div>

          {rejectOpen && (
            <div
              style={{
                background: "#F6F8FC",
                borderRadius: 14,
                padding: 18,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 15 }}>
                Why is it being rejected? The citizen will see this.
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {REJECT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() =>
                      onAskDialog({
                        kind: "reject",
                        value: reason,
                        title: "Reject this report?",
                        body: `Reason shown to the citizen: ${reason}. No units will be sent.`,
                        confirmLabel: "Confirm rejection",
                      })
                    }
                    style={{
                      minHeight: 44,
                      padding: "0 16px",
                      borderRadius: 999,
                      border: "1.5px solid #0F1A33",
                      background: "#FFFFFF",
                      color: "#0F1A33",
                      fontSize: 14,
                    }}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>
          )}

          {canSimConflict && (
            <button
              type="button"
              onClick={() => dispatch({ type: "ARM_CONFLICT" })}
              aria-pressed={state.conflict.status === "armed"}
              style={{
                alignSelf: "flex-start",
                minHeight: 44,
                padding: "0 16px",
                borderRadius: 8,
                border: "1.5px dashed #46526B",
                background: "#FFFFFF",
                color: "#0F1A33",
                fontSize: 14,
              }}
            >
              {state.conflict.status === "armed"
                ? "Conflict ready: now press Approve (tap to cancel)"
                : "Simulate: another approval takes an ambulance first"}
            </button>
          )}
        </div>
      )}

      {wasApproved && (
        <div style={{ background: "#DDEFFA", borderRadius: 14, padding: 24, lineHeight: 1.6 }}>
          <strong style={{ fontSize: 20 }}>Approved and dispatched.</strong>
          <br />
          All assignments were written in one step. Open step 7 to manage the units.
        </div>
      )}

      {rejected && (
        <div
          style={{
            background: "#EEF1F9",
            borderRadius: 14,
            padding: 24,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            lineHeight: 1.6,
          }}
        >
          <div>
            <strong style={{ fontSize: 20 }}>Report rejected.</strong>
            <br />
            Reason: {state.rejectReason}. No units moved. The citizen sees “Not Confirmed”.
          </div>
          <button
            type="button"
            onClick={onReset}
            style={{
              alignSelf: "flex-start",
              minHeight: 46,
              padding: "0 20px",
              borderRadius: 10,
              border: 0,
              background: "#0F1A33",
              color: "#FFFFFF",
              fontSize: 15,
            }}
          >
            Start again
          </button>
        </div>
      )}
    </div>
  );
}
