import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorityDashboard } from "../features/authority-incidents/AuthorityDashboard";
import * as incidentApi from "../features/authority-incidents/api";
import { resourcesApi } from "../features/resources/api";
import type { ResourceSummaryResponse } from "../features/resources/types";

describe("AuthorityDashboard Component", () => {
  const mockStats = {
    active: 5,
    critical: 2,
    dispatched: 3,
    resolved: 10,
  };

  const mockResourceSummary: ResourceSummaryResponse = {
    total_units: 24,
    total_available: 15,
    total_assigned: 9,
    total_needed: 6,
    types: [
      { type: "AMBULANCE", total: 12, available: 4, assigned: 8, needed: 6 }, // shortage (6 > 4)
      { type: "FIRE_TRUCK", total: 4, available: 3, assigned: 1, needed: 0 }, // adequate
      { type: "RESCUE_TEAM", total: 4, available: 4, assigned: 0, needed: 0 },
      { type: "MEDICAL_TEAM", total: 4, available: 4, assigned: 0, needed: 0 },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(incidentApi, "getIncidentStats").mockResolvedValue(mockStats);
    vi.spyOn(resourcesApi, "summary").mockResolvedValue(mockResourceSummary);
  });

  it("renders stat counters with values from getIncidentStats", async () => {
    render(<AuthorityDashboard />);

    await waitFor(() => {
      expect(screen.getByText("Active Incidents")).toBeInTheDocument();
      expect(screen.getByText("Critical Incidents")).toBeInTheDocument();
      expect(screen.getByText("Dispatched")).toBeInTheDocument();
      expect(screen.getByText("Resolved")).toBeInTheDocument();
    });

    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getAllByText("3").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("10")).toBeInTheDocument();
  });

  it("renders resource table and highlights shortage when needed > available", async () => {
    render(<AuthorityDashboard />);

    await waitFor(() => {
      expect(screen.getByText("Response Fleet Availability & Demand")).toBeInTheDocument();
    });

    expect(screen.getByText("Resource Shortage Detected")).toBeInTheDocument();
    expect(screen.getByText("Shortage (-2)")).toBeInTheDocument();
    expect(screen.getAllByText("Adequate").length).toBeGreaterThanOrEqual(1);
  });
});
