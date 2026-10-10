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

  it("renders left-side illustration image without SVG animation overlays", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    const illustrationImg = screen.getByAltText(
      "DisasterAI Emergency Response Operations Illustration",
    );
    expect(illustrationImg).toBeInTheDocument();
    expect(illustrationImg).toHaveClass("object-contain");

    // Ensure no SVG overlay exists
    const svgOverlay = document.querySelector("svg[viewBox='0 0 1058 706']");
    expect(svgOverlay).not.toBeInTheDocument();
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
