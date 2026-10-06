import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import * as authCtx from "../features/auth/AuthContext";
import {
  RequireAuth,
  RequireAuthority,
  RequireCitizen,
} from "../features/auth/RouteGuards";

describe("Route guards", () => {
  it("RequireAuth redirects unauthenticated user to /login", () => {
    vi.spyOn(authCtx, "useAuthContext").mockReturnValue({
      user: null,
      status: "unauthenticated",
      revalidate: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={["/protected"]}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/protected"
            element={
              <RequireAuth>
                <div>Secret Content</div>
              </RequireAuth>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Login Screen")).toBeInTheDocument();
    expect(screen.queryByText("Secret Content")).not.toBeInTheDocument();
  });

  it("RequireCitizen redirects AUTHORITY to /authority", () => {
    vi.spyOn(authCtx, "useAuthContext").mockReturnValue({
      user: {
        id: "auth-1",
        name: "Officer",
        email: "officer@disaster.gov",
        role: "AUTHORITY",
        created_at: "2026-10-06T12:00:00Z",
      },
      status: "authenticated",
      revalidate: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={["/citizen"]}>
        <Routes>
          <Route path="/authority" element={<div>Authority Dashboard</div>} />
          <Route
            path="/citizen"
            element={
              <RequireCitizen>
                <div>Citizen Form</div>
              </RequireCitizen>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Authority Dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Citizen Form")).not.toBeInTheDocument();
  });

  it("RequireAuthority redirects CITIZEN to /citizen", () => {
    vi.spyOn(authCtx, "useAuthContext").mockReturnValue({
      user: {
        id: "cit-1",
        name: "Citizen Jane",
        email: "jane@example.com",
        role: "CITIZEN",
        created_at: "2026-10-06T12:00:00Z",
      },
      status: "authenticated",
      revalidate: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={["/authority"]}>
        <Routes>
          <Route path="/citizen" element={<div>Citizen Portal</div>} />
          <Route
            path="/authority"
            element={
              <RequireAuthority>
                <div>Authority Operations</div>
              </RequireAuthority>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Citizen Portal")).toBeInTheDocument();
    expect(screen.queryByText("Authority Operations")).not.toBeInTheDocument();
  });

  it("renders children when authorized role matches", () => {
    vi.spyOn(authCtx, "useAuthContext").mockReturnValue({
      user: {
        id: "cit-1",
        name: "Citizen Jane",
        email: "jane@example.com",
        role: "CITIZEN",
        created_at: "2026-10-06T12:00:00Z",
      },
      status: "authenticated",
      revalidate: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={["/citizen"]}>
        <Routes>
          <Route
            path="/citizen"
            element={
              <RequireCitizen>
                <div>Citizen Form Allowed</div>
              </RequireCitizen>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Citizen Form Allowed")).toBeInTheDocument();
  });
});
