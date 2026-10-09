import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as authCtx from "../features/auth/AuthContext";
import { LoginPage } from "../features/auth/LoginPage";

describe("LoginPage Component", () => {
  const mockRevalidate = vi.fn();
  const mockLogout = vi.fn();

  beforeEach(() => {
    vi.spyOn(authCtx, "useAuthContext").mockReturnValue({
      user: null,
      status: "unauthenticated",
      revalidate: mockRevalidate,
      logout: mockLogout,
    });
  });

  it("renders left-side hero branding, logo.png, features, and metrics", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(screen.getAllByText("DisasterAI").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Smarter response. Safer communities.")).toBeInTheDocument();
    expect(screen.getByText(/From reports to/i)).toBeInTheDocument();
    expect(screen.getByText("real help.")).toBeInTheDocument();

    const logoImg = screen.getByAltText("DisasterAI Emblem");
    expect(logoImg).toBeInTheDocument();
    expect(logoImg).toHaveAttribute("src", "/logo.png");

    expect(screen.getByText("Quick Reporting")).toBeInTheDocument();
    expect(screen.getByText("AI-Powered Analysis")).toBeInTheDocument();
    expect(screen.getByText("Coordinated Response")).toBeInTheDocument();
    expect(screen.getByText("Safer Communities")).toBeInTheDocument();

    expect(screen.getByText("1,200+")).toBeInTheDocument();
    expect(screen.getByText("People helped")).toBeInTheDocument();
    expect(screen.getByText("98%")).toBeInTheDocument();
    expect(screen.getByText("Coordination")).toBeInTheDocument();
    expect(screen.getByText("Faster")).toBeInTheDocument();
  });

  it("renders right-side login card with email, password, and sign in", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Welcome back")).toBeInTheDocument();
    expect(screen.getByText("Sign in to continue to DisasterAI")).toBeInTheDocument();

    const emailInput = screen.getByLabelText("Email address");
    expect(emailInput).toHaveAttribute("id", "login-email");
    expect(emailInput).toHaveAttribute("type", "email");

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("id", "login-password");
    expect(passwordInput).toHaveAttribute("type", "password");

    const submitBtn = screen.getByRole("button", { name: /Sign in/i });
    expect(submitBtn).toHaveAttribute("id", "login-submit");

    const registerLink = screen.getByRole("link", { name: /Create account/i });
    expect(registerLink).toHaveAttribute("id", "go-to-register");
  });

  it("toggles password visibility when clicking eye button", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput).toHaveAttribute("type", "password");

    const toggleBtn = screen.getByRole("button", { name: /Show password/i });
    fireEvent.click(toggleBtn);
    expect(passwordInput).toHaveAttribute("type", "text");

    const hideBtn = screen.getByRole("button", { name: /Hide password/i });
    fireEvent.click(hideBtn);
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("does NOT contain Continue with Google or Citizen/Authority role buttons", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Google/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Continue with Google/i)).not.toBeInTheDocument();

    const roleCitizenBtn = screen.queryByRole("button", { name: /^Citizen$/i });
    const roleAuthorityBtn = screen.queryByRole("button", { name: /^Authority$/i });
    expect(roleCitizenBtn).not.toBeInTheDocument();
    expect(roleAuthorityBtn).not.toBeInTheDocument();
  });
});
