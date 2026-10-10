import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, fireEvent } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { AuthorityLayout } from "../features/authority-navigation/AuthorityLayout";
import { CitizenHomePage } from "../pages/CitizenHomePage";
import * as authCtx from "../features/auth/AuthContext";
import { citizenReportsApi } from "../features/citizen-reports/api";

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/"]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Collapsible Navigation Sidebar", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(authCtx, "useAuthContext").mockReturnValue({
      user: {
        id: "usr-1",
        name: "Test Commander",
        email: "test@disaster.gov",
        role: "AUTHORITY",
        created_at: new Date().toISOString(),
      },
      status: "authenticated",
      revalidate: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(citizenReportsApi, "listMyReports").mockResolvedValue([]);
  });

  it("collapses and expands the AuthorityLayout sidebar using toggle buttons", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/authority/incidents"]}>
        <AuthorityLayout />
      </MemoryRouter>,
    );

    const aside = container.querySelector("aside");
    expect(aside).toBeInTheDocument();
    expect(aside).toHaveAttribute("aria-hidden", "false");
    expect(aside).toHaveClass("w-64");

    // Header toggle button is present
    const headerToggle = document.getElementById("authority-sidebar-toggle");
    expect(headerToggle).toBeInTheDocument();

    // Click collapse
    fireEvent.click(headerToggle!);

    // Sidebar is now collapsed
    expect(aside).toHaveAttribute("aria-hidden", "true");
    expect(aside).toHaveClass("w-0");
    expect(localStorage.getItem("disasterai_authority_sidebar_collapsed")).toBe("true");

    // Toggle button in header now shows "Expand sidebar"
    expect(headerToggle).toHaveAttribute("aria-label", "Expand sidebar");

    // Click expand
    fireEvent.click(headerToggle!);
    expect(aside).toHaveAttribute("aria-hidden", "false");
    expect(aside).toHaveClass("w-64");
    expect(localStorage.getItem("disasterai_authority_sidebar_collapsed")).toBe("false");
  });

  it("collapses and expands the CitizenHomePage sidebar using toggle buttons", () => {
    const { container } = renderWithClient(<CitizenHomePage />);

    const aside = container.querySelector("aside");
    expect(aside).toBeInTheDocument();
    expect(aside).toHaveAttribute("aria-hidden", "false");
    expect(aside).toHaveClass("w-64");

    // Click collapse via citizen toggle button
    const toggleBtn = document.getElementById("citizen-sidebar-toggle");
    expect(toggleBtn).toBeInTheDocument();
    fireEvent.click(toggleBtn!);

    // Sidebar is now collapsed
    expect(aside).toHaveAttribute("aria-hidden", "true");
    expect(aside).toHaveClass("w-0");
    expect(localStorage.getItem("disasterai_citizen_sidebar_collapsed")).toBe("true");

    // Click expand
    expect(toggleBtn).toHaveAttribute("aria-label", "Expand sidebar");
    fireEvent.click(toggleBtn!);
    expect(aside).toHaveAttribute("aria-hidden", "false");
    expect(aside).toHaveClass("w-64");
    expect(localStorage.getItem("disasterai_citizen_sidebar_collapsed")).toBe("false");
  });
});
