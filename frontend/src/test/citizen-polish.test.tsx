import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReportList } from "../features/citizen-reports/components/ReportList";
import { ReportDetail } from "../features/citizen-reports/components/ReportDetail";
import * as citizenHooks from "../features/citizen-reports/hooks/useCitizenReports";
import type { ReportResponse } from "../features/citizen-reports/types";

describe("Citizen Dashboard Polish", () => {
  describe("ReportList States", () => {
    it("renders polished loading spinner state", () => {
      render(
        <ReportList
          reports={[]}
          isLoading={true}
          onSelectReport={vi.fn()}
          onOpenReportForm={vi.fn()}
        />
      );

      expect(screen.getByText("Loading your emergency reports…")).toBeInTheDocument();
    });

    it("renders friendly empty state with action button when no reports exist", () => {
      const onOpen = vi.fn();
      render(
        <ReportList
          reports={[]}
          isLoading={false}
          onSelectReport={vi.fn()}
          onOpenReportForm={onOpen}
        />
      );

      expect(screen.getByText("No Emergency Reports")).toBeInTheDocument();
      expect(
        screen.getByText(/You haven't reported any emergencies yet/)
      ).toBeInTheDocument();

      const btn = screen.getAllByRole("button", { name: /Report an emergency/i })[1];
      fireEvent.click(btn);
      expect(onOpen).toHaveBeenCalled();
    });

    it("renders error state with retry action when query fails", () => {
      const onRetry = vi.fn();
      render(
        <ReportList
          reports={[]}
          isLoading={false}
          isError={true}
          error={new Error("Network connection dropped")}
          onRetry={onRetry}
          onSelectReport={vi.fn()}
          onOpenReportForm={vi.fn()}
        />
      );

      expect(screen.getByText("Unable to load reports")).toBeInTheDocument();
      expect(screen.getByText("Network connection dropped")).toBeInTheDocument();

      const retryBtn = screen.getByRole("button", { name: "Try Again" });
      fireEvent.click(retryBtn);
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
  });

  describe("ReportDetail Friendly Status Guidance", () => {
    const mockBaseReport: ReportResponse = {
      id: "rep-1",
      incident_id: "inc-1",
      incident_code: "INC-123456",
      status: "PENDING_REVIEW",
      citizen_status: "Under Review",
      description: "Minor flooding near street corner",
      latitude: 12.9716,
      longitude: 77.5946,
      location_text: "123 Main St",
      people_count: 2,
      created_at: new Date().toISOString(),
      reject_reason: null,
      resolution_note: null,
      response_resources: null,
    };

    it("renders calming Under Review status guidance without internal AI jargon", () => {
      vi.spyOn(citizenHooks, "useReportDetail").mockReturnValue({
        data: mockBaseReport,
        isLoading: false,
        error: null,
      } as unknown as ReturnType<typeof citizenHooks.useReportDetail>);

      render(<ReportDetail reportId="rep-1" onBack={vi.fn()} />);

      expect(
        screen.getByText("Your report is under review by emergency response authorities.")
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Coordinators are assessing the situation to dispatch appropriate emergency teams/)
      ).toBeInTheDocument();

      // Ensure no raw AI priority or internal triage terminology is exposed
      expect(screen.queryByText(/priority_score/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/triage/i)).not.toBeInTheDocument();
    });

    it("renders Dispatched status guidance when emergency units are mobilized", () => {
      vi.spyOn(citizenHooks, "useReportDetail").mockReturnValue({
        data: {
          ...mockBaseReport,
          status: "DISPATCHED",
          citizen_status: "Dispatched",
          response_resources: { ambulance: 1, fire_truck: 1 },
        },
        isLoading: false,
        error: null,
      } as unknown as ReturnType<typeof citizenHooks.useReportDetail>);

      render(<ReportDetail reportId="rep-1" onBack={vi.fn()} />);

      expect(
        screen.getByText("Emergency response units have been dispatched to your location.")
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Units are en route or on-scene/)
      ).toBeInTheDocument();
      expect(screen.getByText("Ambulance")).toBeInTheDocument();
      expect(screen.getByText("Fire Rescue Unit")).toBeInTheDocument();
    });

    it("renders Not Confirmed status with plain reject reason when not confirmed", () => {
      vi.spyOn(citizenHooks, "useReportDetail").mockReturnValue({
        data: {
          ...mockBaseReport,
          status: "REJECTED",
          citizen_status: "Not Confirmed",
          reject_reason: "Controlled drill conducted by local safety department.",
        },
        isLoading: false,
        error: null,
      } as unknown as ReturnType<typeof citizenHooks.useReportDetail>);

      render(<ReportDetail reportId="rep-1" onBack={vi.fn()} />);

      expect(
        screen.getByText("This report was reviewed and marked as not confirmed.")
      ).toBeInTheDocument();
      expect(
        screen.getByText("Not confirmed: Controlled drill conducted by local safety department.")
      ).toBeInTheDocument();
    });
  });
});
