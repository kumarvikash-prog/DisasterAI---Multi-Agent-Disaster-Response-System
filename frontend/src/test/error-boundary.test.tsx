import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../shared/components/ErrorBoundary";

function ProblemChild({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("Simulated unexpected rendering crash");
  }
  return <div>Safe child content</div>;
}

describe("ErrorBoundary", () => {
  it("renders children normally when there is no error", () => {
    render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={false} />
      </ErrorBoundary>
    );

    expect(screen.getByText("Safe child content")).toBeInTheDocument();
  });

  it("catches render errors and displays professional fallback screen without raw stack traces", () => {
    // Suppress expected console.error from React and our boundary
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <ProblemChild shouldThrow={true} />
      </ErrorBoundary>
    );

    // Friendly heading and message
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(
      screen.getByText(/An unexpected error occurred while displaying this page/)
    ).toBeInTheDocument();

    // Recovery buttons
    expect(screen.getByRole("button", { name: "Reload Page" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Return to Home" })).toBeInTheDocument();

    // Should NOT expose raw stack trace or raw error message to users
    expect(screen.queryByText("Simulated unexpected rendering crash")).not.toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});
