import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HospitalEditModal } from "../features/hospitals/components/HospitalEditModal";
import { HospitalTable } from "../features/hospitals/components/HospitalTable";
import { hospitalsApi } from "../features/hospitals/api";
import type { HospitalPublic } from "../features/hospitals/types";
import { ApiRequestError } from "../shared/api/client";

const mockHospitals: HospitalPublic[] = [
  {
    id: "hosp-1",
    name: "General Hospital Central",
    latitude: 37.7749,
    longitude: -122.4194,
    total_beds: 100,
    available_beds: 25,
    icu_total: 20,
    icu_available: 5,
    updated_at: "2026-10-06T12:00:00Z",
    updated_by: "auth-1",
  },
];

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe("Hospitals components", () => {
  it("HospitalTable renders facility details and capacities", () => {
    renderWithClient(
      <HospitalTable
        hospitals={mockHospitals}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("General Hospital Central")).toBeInTheDocument();
    expect(screen.getByText("100 beds")).toBeInTheDocument();
    expect(screen.getByText("25")).toBeInTheDocument();
    expect(screen.getByText("20 ICU")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("Edit Capacity")).toBeInTheDocument();
  });

  it("HospitalEditModal prevents submission when available beds exceed total beds", async () => {
    const updateSpy = vi.spyOn(hospitalsApi, "updateAvailability");

    renderWithClient(
      <HospitalEditModal
        hospital={mockHospitals[0]}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const totalInput = screen.getByLabelText("Total General Beds");
    const availInput = screen.getByLabelText("Available General Beds");

    // Set available beds > total beds
    fireEvent.change(totalInput, { target: { value: "50" } });
    fireEvent.change(availInput, { target: { value: "60" } });

    const submitBtn = screen.getByRole("button", { name: "Save Changes" });
    fireEvent.click(submitBtn);

    expect(
      await screen.findByText(/Available beds \(60\) cannot exceed total beds \(50\)/i),
    ).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("HospitalEditModal displays conflict banner on 409 STALE_VERSION", async () => {
    const staleError = new ApiRequestError(409, {
      code: "STALE_VERSION",
      message: "Hospital availability was modified by another user.",
      details: { hospital_id: "hosp-1" },
      request_id: "req-123",
    });

    vi.spyOn(hospitalsApi, "updateAvailability").mockRejectedValue(staleError);
    vi.spyOn(hospitalsApi, "list").mockResolvedValue([
      {
        ...mockHospitals[0],
        total_beds: 120,
        available_beds: 30,
        updated_at: "2026-10-06T12:05:00Z",
      },
    ]);

    renderWithClient(
      <HospitalEditModal
        hospital={mockHospitals[0]}
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    const submitBtn = screen.getByRole("button", { name: "Save Changes" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText(
          /This hospital was updated by another user\. The latest data has been loaded/i,
        ),
      ).toBeInTheDocument();
    });
  });
});
