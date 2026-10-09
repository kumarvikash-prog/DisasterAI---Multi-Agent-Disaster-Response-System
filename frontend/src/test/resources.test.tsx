import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ResourceSummaryCards } from "../features/resources/components/ResourceSummaryCards";
import { ResourceTable } from "../features/resources/components/ResourceTable";
import type { ResourcePublic, ResourceSummaryResponse } from "../features/resources/types";

const mockSummary: ResourceSummaryResponse = {
  total_units: 24,
  total_available: 16,
  total_assigned: 8,
  types: [
    { type: "AMBULANCE", total: 8, available: 6, assigned: 2 },
    { type: "FIRE_TRUCK", total: 6, available: 4, assigned: 2 },
    { type: "RESCUE_TEAM", total: 5, available: 3, assigned: 2 },
    { type: "MEDICAL_TEAM", total: 5, available: 3, assigned: 2 },
  ],
};

const mockResources: ResourcePublic[] = [
  {
    id: "res-1",
    call_sign: "AMB-01",
    type: "AMBULANCE",
    status: "AVAILABLE",
    home_base_name: "Downtown EMS Station",
    home_latitude: 37.7749,
    home_longitude: -122.4194,
    created_at: "2026-10-06T12:00:00Z",
    updated_at: "2026-10-06T12:00:00Z",
  },
  {
    id: "res-2",
    call_sign: "FT-01",
    type: "FIRE_TRUCK",
    status: "ASSIGNED",
    home_base_name: "Central Fire Station 1",
    home_latitude: 37.7833,
    home_longitude: -122.4167,
    created_at: "2026-10-06T12:00:00Z",
    updated_at: "2026-10-06T12:00:00Z",
  },
];

describe("Resources components", () => {
  it("ResourceSummaryCards renders overall counts and type breakdowns", () => {
    render(<ResourceSummaryCards summary={mockSummary} isLoading={false} />);

    // Total metrics
    expect(screen.getByText("Total Units")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("Available Units")).toBeInTheDocument();
    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getByText("Assigned Units")).toBeInTheDocument();
    expect(screen.getByText("8")).toBeInTheDocument();

    // Type cards
    expect(screen.getByText(/Ambulance/i)).toBeInTheDocument();
    expect(screen.getByText("8 total")).toBeInTheDocument();
    expect(screen.getByText(/Fire Truck/i)).toBeInTheDocument();
    expect(screen.getByText("6 total")).toBeInTheDocument();
  });

  it("ResourceTable renders resource units with call signs and statuses", () => {
    const onFilterChange = vi.fn();
    const onRetry = vi.fn();

    render(
      <ResourceTable
        resources={mockResources}
        isLoading={false}
        error={null}
        filters={{}}
        onFilterChange={onFilterChange}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText("AMB-01")).toBeInTheDocument();
    expect(screen.getByText("Downtown EMS Station")).toBeInTheDocument();
    expect(screen.getByText("AVAILABLE")).toBeInTheDocument();

    expect(screen.getByText("FT-01")).toBeInTheDocument();
    expect(screen.getByText("Central Fire Station 1")).toBeInTheDocument();
    expect(screen.getByText("ASSIGNED")).toBeInTheDocument();
  });

  it("ResourceTable invokes filter change callbacks", () => {
    const onFilterChange = vi.fn();
    const onRetry = vi.fn();

    render(
      <ResourceTable
        resources={mockResources}
        isLoading={false}
        error={null}
        filters={{}}
        onFilterChange={onFilterChange}
        onRetry={onRetry}
      />,
    );

    const typeSelect = screen.getByLabelText("Filter by resource type");
    fireEvent.change(typeSelect, { target: { value: "AMBULANCE" } });

    expect(onFilterChange).toHaveBeenCalledWith({ type: "AMBULANCE" });
  });

  it("ResourceTable displays empty state when no resources are found", () => {
    render(
      <ResourceTable
        resources={[]}
        isLoading={false}
        error={null}
        filters={{}}
        onFilterChange={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("No Response Units Found")).toBeInTheDocument();
  });

  it("ResourceTable displays clickable incident ID link when resource is assigned", () => {
    const assignedWithIncident: ResourcePublic[] = [
      {
        id: "res-3",
        call_sign: "AMB-03",
        type: "AMBULANCE",
        status: "ASSIGNED",
        home_base_name: "Lakeview General Hospital",
        home_latitude: 37.78,
        home_longitude: -122.42,
        created_at: "2026-10-06T12:00:00Z",
        updated_at: "2026-10-06T12:00:00Z",
        assigned_incident_id: "inc-138",
        assigned_incident_code: "INC-000138",
      },
    ];

    render(
      <ResourceTable
        resources={assignedWithIncident}
        isLoading={false}
        error={null}
        filters={{}}
        onFilterChange={vi.fn()}
        onRetry={vi.fn()}
      />,
    );

    const link = screen.getByRole("link", { name: /view assigned incident inc-000138/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveTextContent("INC-000138");
    expect(link).toHaveAttribute("href", "/authority/incidents?incident=INC-000138");
    expect(link).toHaveClass("text-blue-600");
  });

  it("ResourceTable resolves incident from assignments mapping prop", () => {
    render(
      <ResourceTable
        resources={mockResources}
        isLoading={false}
        error={null}
        filters={{}}
        onFilterChange={vi.fn()}
        onRetry={vi.fn()}
        assignments={{
          "res-2": { incidentId: "inc-138", incidentCode: "INC-000138" },
        }}
      />,
    );

    // FT-01 (res-2) is ASSIGNED and mapped to INC-000138
    const link = screen.getByRole("link", { name: /view assigned incident inc-000138/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveTextContent("INC-000138");

    // AMB-01 (res-1) is AVAILABLE, should show dash
    const dashes = screen.getAllByLabelText("No active incident assignment");
    expect(dashes.length).toBeGreaterThanOrEqual(1);
    expect(dashes[0]).toHaveTextContent("—");
  });

  it("ResourceTable displays em dash for assigned resource if no authoritative assignment exists", () => {
    render(
      <ResourceTable
        resources={[
          {
            id: "res-orphaned",
            call_sign: "RESCUE-01",
            type: "RESCUE_TEAM",
            status: "ASSIGNED",
            home_base_name: "Disaster Center",
            home_latitude: 37.78,
            home_longitude: -122.42,
            created_at: "2026-10-06T12:00:00Z",
            updated_at: "2026-10-06T12:00:00Z",
          },
        ]}
        isLoading={false}
        error={null}
        filters={{}}
        onFilterChange={vi.fn()}
        onRetry={vi.fn()}
        assignments={{}}
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByLabelText("No active incident assignment")).toHaveTextContent("—");
  });
});
