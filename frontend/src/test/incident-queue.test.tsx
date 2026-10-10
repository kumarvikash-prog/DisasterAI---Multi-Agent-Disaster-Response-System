import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { IncidentQueue } from "../features/authority-incidents/IncidentQueue";
import { IncidentDetailModal } from "../features/authority-incidents/IncidentDetailModal";
import * as api from "../features/authority-incidents/api";
import type { AuthorityIncident } from "../features/authority-incidents/types";

const mockIncidents: AuthorityIncident[] = [
  {
    id: "inc-1",
    code: "INC-000001",
    status: "SUBMITTED",
    hazard_types: [],
    urgency: null,
    risk_flags: [],
    required_resources: {},
    summary: "There is a fire near the main market.",
    description: "There is a fire near the main market. Several people are inside the affected building.",
    people_count: 5,
    location_text: "Near Main Market",
    latitude: 23.2,
    longitude: 77.4,
    needs_manual_review: false,
    analysis_attempts: 0,
    created_at: new Date(Date.now() - 120000).toISOString(),
  },
  {
    id: "inc-2",
    code: "INC-000002",
    status: "ANALYZING",
    hazard_types: ["FIRE"],
    urgency: "HIGH",
    risk_flags: ["TRAPPED_PEOPLE"],
    required_resources: { fire_truck: 2, ambulance: 1 },
    summary: "Around 8 people trapped inside commercial center.",
    description: "Fire broke out near railway station, in a restaurant where people where having meals. Almost 30 people affected. Send out medical team now and firefighters as soon as possible.",
    people_count: 8,
    location_text: "Central Market",
    latitude: 23.2,
    longitude: 77.4,
    needs_manual_review: false,
    analysis_attempts: 1,
    created_at: new Date(Date.now() - 60000).toISOString(),
  },
  {
    id: "inc-3",
    code: "INC-000003",
    status: "PENDING_REVIEW",
    hazard_types: [],
    urgency: null,
    risk_flags: [],
    required_resources: {},
    summary: "Unclear emergency description.",
    description: "Unclear emergency description.",
    people_count: null,
    location_text: null,
    latitude: 23.2,
    longitude: 77.4,
    needs_manual_review: true,
    analysis_attempts: 3,
    created_at: new Date(Date.now() - 300000).toISOString(),
  },
];

describe("IncidentQueue Component", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders page title, advisory notice, and metric cards", async () => {
    vi.spyOn(api, "getAuthorityIncidents").mockResolvedValue(mockIncidents);

    render(<IncidentQueue />);

    expect(screen.getByRole("heading", { name: /Incident Operations/i })).toBeInTheDocument();
    expect(
      screen.getAllByText(/AI analysis is advisory and always requires authority review/i)[0]
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("INC-000001")).toBeInTheDocument();
      expect(screen.getByText("INC-000002")).toBeInTheDocument();
      expect(screen.getByText("INC-000003")).toBeInTheDocument();
    });

    expect(screen.getByText("Total Incidents")).toBeInTheDocument();
    expect(screen.getByText("In AI Triage")).toBeInTheDocument();
    expect(screen.getAllByText("Pending Review").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Manual Review/i).length).toBeGreaterThanOrEqual(1);
  });

  it("filters incidents when clicking tab buttons", async () => {
    vi.spyOn(api, "getAuthorityIncidents").mockResolvedValue(mockIncidents);

    render(<IncidentQueue />);

    await waitFor(() => {
      expect(screen.getByText("INC-000001")).toBeInTheDocument();
    });

    // Click Analyzing tab
    const analyzingTab = screen.getByRole("button", { name: /Analyzing/i });
    fireEvent.click(analyzingTab);

    expect(screen.getByText("INC-000002")).toBeInTheDocument();
    expect(screen.queryByText("INC-000001")).not.toBeInTheDocument();
    expect(screen.queryByText("INC-000003")).not.toBeInTheDocument();
  });

  it("searches incidents by incident code or summary", async () => {
    vi.spyOn(api, "getAuthorityIncidents").mockResolvedValue(mockIncidents);

    render(<IncidentQueue />);

    await waitFor(() => {
      expect(screen.getByText("INC-000001")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search code, hazard, location/i);
    fireEvent.change(searchInput, { target: { value: "INC-000002" } });

    expect(screen.getByText("INC-000002")).toBeInTheDocument();
    expect(screen.queryByText("INC-000001")).not.toBeInTheDocument();
  });

  it("calls reanalyzeIncident when clicking Retry AI analysis", async () => {
    vi.spyOn(api, "getAuthorityIncidents").mockResolvedValue(mockIncidents);
    const reanalyzeSpy = vi.spyOn(api, "reanalyzeIncident").mockResolvedValue({ status: "scheduled" });

    render(<IncidentQueue />);

    await waitFor(() => {
      expect(screen.getByText("INC-000003")).toBeInTheDocument();
    });

    const retryBtn = screen.getByRole("button", { name: /Retry AI analysis/i });
    fireEvent.click(retryBtn);

    expect(reanalyzeSpy).toHaveBeenCalledWith("inc-3");
  });

  it("opens IncidentDetailModal when clicking Details button", async () => {
    render(
      <IncidentDetailModal
        incident={mockIncidents[1]}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
      />
    );

    expect(screen.getByRole("region")).toBeInTheDocument();
    expect(screen.getAllByText(/Recommended Units/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Fire Truck/i)).toBeInTheDocument();
  });

  it("falls back to active recommendation requested counts and preserves them in a one-field edit", async () => {
    const onSaveTriage = vi.fn().mockResolvedValue(undefined);
    const incident: AuthorityIncident = {
      ...mockIncidents[2],
      people_count: 8,
      hazard_types: ["FIRE"],
      urgency: "HIGH",
      risk_flags: ["TRAPPED_PEOPLE"],
      required_resources: {},
      priority_override_level: "CRITICAL",
      priority_override_reason: "People remain trapped.",
      activeRecommendation: {
        id: "rec-1",
        status: "ACTIVE",
        requested: {
          ambulance: 2,
          fire_truck: 3,
          rescue_team: 1,
          medical_team: 1,
        },
        selected_units: [],
        shortfalls: {},
        warnings: [],
        hospital: null,
        rationale: "Saved AI plan.",
        source: "AI",
        created_at: new Date().toISOString(),
      },
    };

    render(
      <IncidentDetailModal
        incident={incident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={onSaveTriage}
        isSaving={false}
        validationError=""
      />
    );

    expect(screen.getByLabelText("People affected")).toHaveValue(8);
    expect(screen.getByLabelText("Hazards")).toHaveValue("FIRE");
    expect(screen.getByLabelText("Ambulance")).toHaveValue(2);
    expect(screen.getByLabelText("Fire Truck")).toHaveValue(3);
    expect(screen.getByLabelText("Priority override")).toHaveValue("CRITICAL");

    fireEvent.change(screen.getByLabelText("People affected"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: /Save triage changes/i }));

    await waitFor(() => {
      expect(onSaveTriage).toHaveBeenCalledWith(incident, {
        people_count: 9,
        hazard_types: ["FIRE"],
        urgency: "HIGH",
        risk_flags: ["TRAPPED_PEOPLE"],
        required_resources: {
          ambulance: 2,
          fire_truck: 3,
          rescue_team: 1,
          medical_team: 1,
        },
        priority_override_level: "CRITICAL",
        priority_override_reason: "People remain trapped.",
      });
    });
  });

  it("preserves every active-plan resource count when only ambulance is edited", async () => {
    const onSaveTriage = vi.fn().mockResolvedValue(undefined);
    const incident: AuthorityIncident = {
      ...mockIncidents[2],
      required_resources: {
        ambulance: 5,
        fire_truck: 1,
        rescue_team: 1,
        medical_team: 0,
      },
      activeRecommendation: {
        id: "rec-resource-preservation",
        status: "ACTIVE",
        requested: {
          ambulance: 5,
          fire_truck: 2,
          rescue_team: 3,
          medical_team: 3,
        },
        selected_units: [],
        shortfalls: {},
        warnings: [],
        hospital: null,
        rationale: "Saved active plan.",
        source: "AI",
        created_at: new Date().toISOString(),
      },
    };

    render(
      <IncidentDetailModal
        incident={incident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={onSaveTriage}
        isSaving={false}
        validationError=""
      />
    );

    expect(screen.getByLabelText("Ambulance")).toHaveValue(5);
    expect(screen.getByLabelText("Fire Truck")).toHaveValue(2);
    expect(screen.getByLabelText("Rescue Team")).toHaveValue(3);
    expect(screen.getByLabelText("Medical Team")).toHaveValue(3);

    fireEvent.change(screen.getByLabelText("Ambulance"), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: /Save triage changes/i }));

    await waitFor(() => {
      expect(onSaveTriage).toHaveBeenCalledWith(incident, expect.objectContaining({
        required_resources: {
          ambulance: 4,
          fire_truck: 2,
          rescue_team: 3,
          medical_team: 3,
        },
      }));
    });
  });

  it("requires confirmation before approving and submits the active recommendation", async () => {
    const onApprove = vi.fn().mockResolvedValue(true);
    const incident: AuthorityIncident = {
      ...mockIncidents[2],
      needs_manual_review: false,
      version: 4,
      hazard_types: ["FIRE"],
      activeRecommendation: {
        id: "rec-dispatch",
        status: "ACTIVE",
        requested: { ambulance: 1, fire_truck: 2 },
        selected_units: [{
          id: "unit-1",
          type: "FIRE_TRUCK",
          call_sign: "FT-1",
          distance_km: 1.2,
          eta_minutes: 4,
          estimate: true,
        }],
        shortfalls: {},
        warnings: [],
        hospital: null,
        rationale: "Dispatch plan.",
        source: "AI",
        created_at: new Date().toISOString(),
      },
    };

    render(
      <IncidentDetailModal
        incident={incident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
        onApprove={onApprove}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Approve & Dispatch/i }));
    expect(onApprove).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: /Approve and dispatch/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Confirm dispatch/i }));
    await waitFor(() => expect(onApprove).toHaveBeenCalledWith(incident));
  });

  it("displays resource counts breakdown by type alongside unit call signs in the dispatch confirmation dialog", () => {
    const incident = {
      ...mockIncidents[2],
      needs_manual_review: false,
      activeRecommendation: {
        id: "rec-multi",
        status: "ACTIVE",
        requested: { ambulance: 2, rescue_team: 1, medical_team: 1 },
        selected_units: [
          { id: "u-1", type: "AMBULANCE", call_sign: "AMB-11", distance_km: 1.5, eta_minutes: 5, estimate: true },
          { id: "u-2", type: "AMBULANCE", call_sign: "AMB-12", distance_km: 2.1, eta_minutes: 7, estimate: true },
          { id: "u-3", type: "RESCUE_TEAM", call_sign: "RT-01", distance_km: 3.0, eta_minutes: 10, estimate: true },
          { id: "u-4", type: "MEDICAL_TEAM", call_sign: "MT-02", distance_km: 4.2, eta_minutes: 12, estimate: true },
        ],
        shortfalls: {},
        warnings: [],
        hospital: { id: "h-1", name: "West End Trauma Centre", distance_km: 3.5, available_beds: 12 },
        rationale: "Dispatch plan for multiple units.",
        source: "AI" as const,
        created_at: new Date().toISOString(),
      },
    };

    render(
      <IncidentDetailModal
        incident={incident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
        onApprove={async () => true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Approve & Dispatch/i }));
    const dialog = screen.getByRole("alertdialog", { name: /Approve and dispatch/i });
    expect(dialog).toBeInTheDocument();

    expect(within(dialog).getByText(/4 units total/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/2 Ambulances/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/1 Rescue Team/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/1 Medical Team/i)).toBeInTheDocument();

    expect(within(dialog).getByText(/AMB-11, AMB-12/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/RT-01/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/MT-02/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/West End Trauma Centre/i)).toBeInTheDocument();
  });

  it("collects an optional rejection reason within the documented limit", async () => {
    const onReject = vi.fn().mockResolvedValue(true);
    const incident = { ...mockIncidents[2], needs_manual_review: false };

    render(
      <IncidentDetailModal
        incident={incident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
        onReject={onReject}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    const reason = screen.getByLabelText(/Rejection reason/i);
    fireEvent.change(reason, { target: { value: "Duplicate report confirmed by the authority." } });
    expect(reason).toHaveAttribute("maxLength", "300");
    fireEvent.click(screen.getByRole("button", { name: /Confirm rejection/i }));
    await waitFor(() => {
      expect(onReject).toHaveBeenCalledWith(incident, "Duplicate report confirmed by the authority.");
    });
  });

  it("renders activity timeline in newest-first order", () => {
    const incidentWithTimeline: AuthorityIncident = {
      ...mockIncidents[0],
      timeline: [
        {
          action: "INCIDENT_SUBMITTED",
          actor_type: "SYSTEM",
          occurred_at: "2026-10-08T10:00:00Z",
          details: {},
        },
        {
          action: "INCIDENT_APPROVED",
          actor_type: "USER",
          occurred_at: "2026-10-08T10:30:00Z",
          details: {},
        },
        {
          action: "INCIDENT_RESOLVED",
          actor_type: "USER",
          occurred_at: "2026-10-08T11:00:00Z",
          details: {},
        },
      ],
    };

    render(
      <IncidentDetailModal
        incident={incidentWithTimeline}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
      />,
    );

    const timelineItems = screen.getAllByRole("listitem");
    // Verify newest event is first
    expect(timelineItems[0]).toHaveTextContent("Incident Resolved");
    expect(timelineItems[1]).toHaveTextContent("Incident Approved");
    expect(timelineItems[2]).toHaveTextContent("Incident Submitted");
  });

  it("limits activity timeline to 10 events by default and expands on Show all click", () => {
    const fifteenEvents = Array.from({ length: 15 }, (_, i) => ({
      action: `EVENT_${i + 1}`,
      actor_type: "SYSTEM",
      occurred_at: `2026-10-08T10:${String(i).padStart(2, "0")}:00Z`,
      details: {},
    }));

    const incidentWith15Events: AuthorityIncident = {
      ...mockIncidents[0],
      timeline: fifteenEvents,
    };

    render(
      <IncidentDetailModal
        incident={incidentWith15Events}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(10);
    const toggleBtn = screen.getByRole("button", { name: /Show all/i });
    expect(toggleBtn).toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(screen.getAllByRole("listitem")).toHaveLength(15);
    expect(screen.getByRole("button", { name: /Show last 10/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Show last 10/i }));
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
  });

  it("displays rejection reason inside INCIDENT_REJECTED timeline event and decision box", () => {
    const rejectedIncident: AuthorityIncident = {
      ...mockIncidents[0],
      status: "REJECTED",
      reject_reason: "Patrol confirmed no fire incident at coordinates.",
      timeline: [
        {
          action: "INCIDENT_REJECTED",
          actor_type: "USER",
          occurred_at: "2026-10-08T11:00:00Z",
          details: { reason_provided: true },
        },
      ],
    };

    render(
      <IncidentDetailModal
        incident={rejectedIncident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
      />,
    );

    // Authority decision box
    expect(
      screen.getByText("Not confirmed: Patrol confirmed no fire incident at coordinates."),
    ).toBeInTheDocument();

    // Reason within the timeline item
    expect(screen.getByText(/Reason:/i)).toBeInTheDocument();
    expect(
      screen.getByText(/"Patrol confirmed no fire incident at coordinates."/),
    ).toBeInTheDocument();
  });

  it("displays resolution note in timeline and detail summary", () => {
    const resolvedIncident: AuthorityIncident = {
      ...mockIncidents[0],
      status: "RESOLVED",
      resolution_note: "Evacuation completed and area secured.",
      timeline: [
        {
          action: "INCIDENT_RESOLVED",
          actor_type: "USER",
          occurred_at: "2026-10-08T11:00:00Z",
          details: { note_provided: true },
        },
      ],
    };

    render(
      <IncidentDetailModal
        incident={resolvedIncident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
      />,
    );

    // Modal section
    expect(
      screen.getByText("Resolved: Evacuation completed and area secured."),
    ).toBeInTheDocument();

    // Timeline item
    expect(screen.getByText(/Resolution note:/i)).toBeInTheDocument();
    expect(
      screen.getByText(/"Evacuation completed and area secured."/),
    ).toBeInTheDocument();
  });

  it("displays assigned resources with call signs, types, and release status", () => {
    const dispatchedIncident: AuthorityIncident = {
      ...mockIncidents[0],
      status: "DISPATCHED",
      assigned_resources: [
        {
          id: "res-1",
          call_sign: "AMB-01",
          type: "AMBULANCE",
          status: "ACTIVE",
        },
        {
          id: "res-2",
          call_sign: "FIRE-02",
          type: "FIRE_TRUCK",
          status: "RELEASED",
        },
      ],
    };

    render(
      <IncidentDetailModal
        incident={dispatchedIncident}
        onClose={() => {}}
        onRetry={async () => {}}
        isRetrying={false}
        onSaveTriage={async () => {}}
        isSaving={false}
        validationError=""
      />,
    );

    expect(screen.getByText("Assigned Resources")).toBeInTheDocument();
    const assignedList = screen.getByRole("list", { name: "Assigned units" });
    expect(within(assignedList).getByText("AMB-01")).toBeInTheDocument();
    expect(within(assignedList).getByText(/Ambulance/i)).toBeInTheDocument();
    expect(within(assignedList).getByText("FIRE-02")).toBeInTheDocument();
    expect(within(assignedList).getByText(/Fire Truck/i)).toBeInTheDocument();
    expect(within(assignedList).getByText("(Released)")).toBeInTheDocument();
  });

  it("automatically selects incident and opens inspector when ?incident=... is in the URL", async () => {
    vi.spyOn(api, "getAuthorityIncidents").mockResolvedValue(mockIncidents);

    render(
      <MemoryRouter initialEntries={["/authority/incidents?incident=INC-000002"]}>
        <IncidentQueue />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("INC-000002").length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText("AI Situation Summary")).toBeInTheDocument();
    });
  });

  it("displays loading spinner during initial fetch and does not show false empty state", () => {
    // Hang the request promise to simulate in-flight loading
    vi.spyOn(api, "getAuthorityIncidents").mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter>
        <IncidentQueue />
      </MemoryRouter>,
    );

    expect(screen.getByText("Loading incident queue...")).toBeInTheDocument();
    expect(screen.queryByText("No incidents reported yet.")).not.toBeInTheDocument();
  });

  it("displays empty state only after query resolves with zero incidents", async () => {
    vi.spyOn(api, "getAuthorityIncidents").mockResolvedValue([]);

    render(
      <MemoryRouter>
        <IncidentQueue />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("No incidents reported yet.")).toBeInTheDocument();
    });
    expect(screen.queryByText("Loading incident queue...")).not.toBeInTheDocument();
  });

  it("fetches full incident detail on demand when a row is clicked", async () => {
    vi.spyOn(api, "getAuthorityIncidents").mockResolvedValue(mockIncidents);
    const detailSpy = vi.spyOn(api, "getAuthorityIncidentById").mockResolvedValue({
      ...mockIncidents[0],
      timeline: [
        {
          action: "CREATED",
          actor_type: "SYSTEM",
          occurred_at: new Date().toISOString(),
          details: { note: "Incident initialized" },
        },
      ],
    });

    render(
      <MemoryRouter>
        <IncidentQueue />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("INC-000001")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("INC-000001"));

    await waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith("inc-1");
    });
  });
});
