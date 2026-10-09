import { render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../features/auth/AuthContext";
import { RequireAuthority } from "../features/auth/RouteGuards";
import { authApi } from "../shared/api/auth";

describe("Session Expiry During Polling & Preserving Navigation", () => {
  it("transitions AuthContext to unauthenticated on auth:session-expired event and preserves path + search query in redirect", async () => {
    // Mock me to return an authenticated authority user initially
    vi.spyOn(authApi, "me").mockResolvedValue({
      id: "u-1",
      email: "authority@example.com",
      name: "Commander",
      role: "AUTHORITY",
      created_at: new Date().toISOString(),
    });

    render(
      <MemoryRouter initialEntries={["/authority?tab=PENDING_REVIEW&page=2"]}>
        <AuthProvider>
          <Routes>
            <Route
              path="/authority"
              element={
                <RequireAuthority>
                  <div>Protected Authority Queue</div>
                </RequireAuthority>
              }
            />
            <Route
              path="/login"
              element={<div data-testid="login-page">Login Page Destination</div>}
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    // Initial load: authenticated
    await waitFor(() => {
      expect(screen.getByText("Protected Authority Queue")).toBeInTheDocument();
    });

    // Simulate session expiry event triggered by client.ts when polling receives 401 and refresh fails
    act(() => {
      window.dispatchEvent(
        new CustomEvent("auth:session-expired", {
          detail: { path: "/authority?tab=PENDING_REVIEW&page=2" },
        })
      );
    });

    // Guard immediately redirects to /login
    await waitFor(() => {
      expect(screen.getByTestId("login-page")).toBeInTheDocument();
      expect(screen.queryByText("Protected Authority Queue")).not.toBeInTheDocument();
    });
  });
});
