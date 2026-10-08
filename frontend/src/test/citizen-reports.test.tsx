import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { citizenReportsApi } from "../features/citizen-reports/api";
import { ReportDetail } from "../features/citizen-reports/components/ReportDetail";
import { ReportForm } from "../features/citizen-reports/components/ReportForm";
import { ReportList } from "../features/citizen-reports/components/ReportList";
import type { ReportResponse } from "../features/citizen-reports/types";

const mockReport: ReportResponse = {
  id: "rep-12345",
  incident_id: "inc-12345",
  incident_code: "INC-000042",
  status: "SUBMITTED",
  citizen_status: "Under Review",
  description: "Smoke and flame rising from basement power generator.",
  people_count: 3,
  latitude: 23.2599,
  longitude: 77.4126,
  location_text: "Near Central Metro Station, Gate 1",
  created_at: new Date(Date.now() - 120_000).toISOString(), // 2 minutes ago
};

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("Citizen Reports — ReportForm validation and behavior", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("validates description minimum 10 characters and whitespace trimming", async () => {
    renderWithClient(
      <ReportForm onSuccess={vi.fn()} onCancel={vi.fn()} />,
    );

    const submitBtn = screen.getByRole("button", { name: /Submit Emergency Report/i });

    // Empty description
    fireEvent.click(submitBtn);
    expect(
      await screen.findByText("Description must be at least 10 characters long."),
    ).toBeInTheDocument();

    // Whitespace only
    const descInput = screen.getByPlaceholderText(/Describe the situation/i);
    fireEvent.change(descInput, { target: { value: "          " } });
    fireEvent.click(submitBtn);
    expect(
      screen.getByText("Description must be at least 10 characters long."),
    ).toBeInTheDocument();

    // Less than 10 characters
    fireEvent.change(descInput, { target: { value: "Short" } });
    fireEvent.click(submitBtn);
    expect(
      screen.getByText("Description must be at least 10 characters long."),
    ).toBeInTheDocument();
  });

  it("validates people count: rejects negative, decimal, and huge numbers", async () => {
    renderWithClient(
      <ReportForm onSuccess={vi.fn()} onCancel={vi.fn()} />,
    );

    const descInput = screen.getByPlaceholderText(/Describe the situation/i);
    fireEvent.change(descInput, { target: { value: "A valid emergency description text" } });

    const peopleInput = screen.getByPlaceholderText(/e\.g\. 0, 5, 20/i);
    const submitBtn = screen.getByRole("button", { name: /Submit Emergency Report/i });

    // Negative count
    fireEvent.change(peopleInput, { target: { value: "-3" } });
    fireEvent.click(submitBtn);
    expect(
      await screen.findByText("People affected cannot be negative."),
    ).toBeInTheDocument();

    // Decimal count
    fireEvent.change(peopleInput, { target: { value: "4.5" } });
    fireEvent.click(submitBtn);
    expect(
      await screen.findByText("People affected must be a whole integer."),
    ).toBeInTheDocument();

    // Huge count
    fireEvent.change(peopleInput, { target: { value: "100005" } });
    fireEvent.click(submitBtn);
    expect(
      await screen.findByText("People affected cannot exceed 100,000."),
    ).toBeInTheDocument();
  });

  it("distinguishes people count: blank sends null, 0 sends 0", async () => {
    const submitSpy = vi.spyOn(citizenReportsApi, "submitReport").mockResolvedValue({
      ...mockReport,
      people_count: 0,
    });

    renderWithClient(
      <ReportForm onSuccess={vi.fn()} onCancel={vi.fn()} />,
    );

    const descInput = screen.getByPlaceholderText(/Describe the situation/i);
    fireEvent.change(descInput, { target: { value: "Emergency fire in commercial building" } });

    const latInput = screen.getByPlaceholderText(/e\.g\. 23\.259933/i);
    const lngInput = screen.getByPlaceholderText(/e\.g\. 77\.412615/i);
    fireEvent.change(latInput, { target: { value: "23.25" } });
    fireEvent.change(lngInput, { target: { value: "77.41" } });

    const peopleInput = screen.getByPlaceholderText(/e\.g\. 0, 5, 20/i);
    const submitBtn = screen.getByRole("button", { name: /Submit Emergency Report/i });

    // When 0 is explicitly entered
    fireEvent.change(peopleInput, { target: { value: "0" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalled();
    });
    expect(submitSpy.mock.calls[0][0].people_count).toBe(0);

    // When blank is left
    submitSpy.mockClear();
    fireEvent.change(peopleInput, { target: { value: "" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalled();
    });
    expect(submitSpy.mock.calls[0][0].people_count).toBeNull();
  });

  it("handles geolocation error states without blocking manual entry", async () => {
    const mockGeolocation = {
      getCurrentPosition: vi.fn((_success, error) => {
        error({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
      }),
    };
    vi.stubGlobal("navigator", { ...navigator, geolocation: mockGeolocation });

    renderWithClient(
      <ReportForm onSuccess={vi.fn()} onCancel={vi.fn()} />,
    );

    const geoBtn = screen.getByRole("button", { name: /Use my location/i });
    fireEvent.click(geoBtn);

    expect(
      await screen.findByText("Location permission denied. Please enter coordinates manually."),
    ).toBeInTheDocument();

    // Manual fields remain fully enabled and editable
    const latInput = screen.getByPlaceholderText(/e\.g\. 23\.259933/i);
    expect(latInput).not.toBeDisabled();
    fireEvent.change(latInput, { target: { value: "23.25" } });
    expect(latInput).toHaveValue(23.25);
  });

  it("persists Idempotency-Key across submission retries", async () => {
    const capturedKeys: string[] = [];
    const submitSpy = vi
      .spyOn(citizenReportsApi, "submitReport")
      .mockImplementation((_data, key) => {
        capturedKeys.push(key);
        if (capturedKeys.length === 1) {
          return Promise.reject(new Error("Network timeout"));
        }
        return Promise.resolve(mockReport);
      });

    renderWithClient(
      <ReportForm onSuccess={vi.fn()} onCancel={vi.fn()} />,
    );

    fireEvent.change(screen.getByPlaceholderText(/Describe the situation/i), {
      target: { value: "Emergency fire in commercial building" },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 23\.259933/i), {
      target: { value: "23.25" },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 77\.412615/i), {
      target: { value: "77.41" },
    });

    const submitBtn = screen.getByRole("button", { name: /Submit Emergency Report/i });

    // First attempt fails
    fireEvent.click(submitBtn);
    expect(await screen.findByText("Network timeout")).toBeInTheDocument();

    // Second attempt (retry)
    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(capturedKeys.length).toBe(2);
    });

    expect(submitSpy).toHaveBeenCalledTimes(2);
    // Idempotency key must remain identical across retries
    expect(capturedKeys[0]).toBe(capturedKeys[1]);
  });
});

describe("Citizen Reports — Dashboard List & Detail Views", () => {
  it("renders ReportList with incident code, status badge, and relative time", () => {
    const onSelectSpy = vi.fn();
    render(
      <ReportList
        reports={[mockReport]}
        isLoading={false}
        onSelectReport={onSelectSpy}
        onOpenReportForm={vi.fn()}
      />,
    );

    expect(screen.getByText("INC-000042")).toBeInTheDocument();
    expect(screen.getByText("Under Review")).toBeInTheDocument();
    expect(screen.getByText(/2 minutes ago/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText("INC-000042"));
    expect(onSelectSpy).toHaveBeenCalledWith("rep-12345");
  });

  it("renders ReportDetail with plain text (no dangerous HTML) and shows metadata", async () => {
    const htmlReport: ReportResponse = {
      ...mockReport,
      description: "<script>alert('xss')</script> Plain text rendering test",
    };
    vi.spyOn(citizenReportsApi, "getReport").mockResolvedValue(htmlReport);

    renderWithClient(
      <ReportDetail reportId="rep-12345" onBack={vi.fn()} />,
    );

    expect(await screen.findByText("INC-000042")).toBeInTheDocument();
    expect(screen.getByText("Under Review")).toBeInTheDocument();

    const descEl = document.getElementById("report-detail-description");
    expect(descEl).not.toBeNull();
    // Must be literal textContent, not rendered HTML element
    expect(descEl?.textContent).toContain("<script>alert('xss')</script>");
    expect(descEl?.getElementsByTagName("script").length).toBe(0);

    expect(screen.getByText(/Checking live updates every 20 seconds/i)).toBeInTheDocument();
  });

  it("displays resolution note to citizen when present and omits section when absent", async () => {
    const resolvedReportWithNote: ReportResponse = {
      ...mockReport,
      status: "RESOLVED",
      citizen_status: "Resolved",
      resolution_note: "Rescue team reached the location and all affected people were safely evacuated.",
    };
    vi.spyOn(citizenReportsApi, "getReport").mockResolvedValue(resolvedReportWithNote);

    const { unmount } = renderWithClient(
      <ReportDetail reportId="rep-12345" onBack={vi.fn()} />,
    );

    expect(await screen.findByText("Resolved")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Resolved: Rescue team reached the location and all affected people were safely evacuated.",
      ),
    ).toBeInTheDocument();
    unmount();

    // When resolution_note is absent, no empty Resolved: section appears
    const resolvedReportWithoutNote: ReportResponse = {
      ...mockReport,
      status: "RESOLVED",
      citizen_status: "Resolved",
      resolution_note: null,
    };
    vi.spyOn(citizenReportsApi, "getReport").mockResolvedValue(resolvedReportWithoutNote);

    renderWithClient(
      <ReportDetail reportId="rep-12345" onBack={vi.fn()} />,
    );

    expect(await screen.findByText("Resolved")).toBeInTheDocument();
    expect(screen.queryByText(/Resolved:/i)).not.toBeInTheDocument();
    expect(document.getElementById("report-detail-resolution-note")).toBeNull();
  });

  it("displays aggregated response resources to citizen without operational identifiers", async () => {
    const dispatchedReport: ReportResponse = {
      ...mockReport,
      status: "DISPATCHED",
      citizen_status: "Dispatched",
      response_resources: {
        AMBULANCE: 2,
        FIRE_TRUCK: 1,
      },
    };
    vi.spyOn(citizenReportsApi, "getReport").mockResolvedValue(dispatchedReport);

    renderWithClient(
      <ReportDetail reportId="rep-12345" onBack={vi.fn()} />,
    );

    expect(await screen.findByText("Response Resources")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("Ambulances")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("Fire Rescue Unit")).toBeInTheDocument();

    // Confirm internal identifiers and call signs are NOT present
    expect(screen.queryByText(/AMB-01/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/FIRE-02/i)).not.toBeInTheDocument();
  });

  it("displays rejection reason under Authority update for rejected report", async () => {
    const rejectedReport: ReportResponse = {
      ...mockReport,
      status: "REJECTED",
      citizen_status: "Not Confirmed",
      reject_reason: "Patrol confirmed no fire incident at coordinates.",
    };
    vi.spyOn(citizenReportsApi, "getReport").mockResolvedValue(rejectedReport);

    renderWithClient(
      <ReportDetail reportId="rep-12345" onBack={vi.fn()} />,
    );

    expect(await screen.findByText("Not Confirmed")).toBeInTheDocument();
    expect(
      screen.getByText("Not confirmed: Patrol confirmed no fire incident at coordinates."),
    ).toBeInTheDocument();
  });
});
