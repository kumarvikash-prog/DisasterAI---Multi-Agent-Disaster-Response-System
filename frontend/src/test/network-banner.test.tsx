import { fireEvent, render, screen } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { NetworkStatusBanner } from "../shared/components/NetworkStatusBanner";

describe("NetworkStatusBanner", () => {
  it("renders nothing when online and server is not waking", () => {
    const { container } = render(<NetworkStatusBanner />);
    expect(container.firstChild).toBeNull();
  });

  it("shows offline banner when offline event is fired and dismisses on user click", () => {
    render(<NetworkStatusBanner />);

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });

    expect(
      screen.getByText(/You are currently offline. Network requests may fail/)
    ).toBeInTheDocument();

    // User can dismiss
    const dismissBtn = screen.getByRole("button", { name: "Dismiss offline banner" });
    fireEvent.click(dismissBtn);

    expect(
      screen.queryByText(/You are currently offline. Network requests may fail/)
    ).not.toBeInTheDocument();

    // Online event restores online state
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
  });

  it("shows and hides waking server banner based on server:connection-state event", () => {
    render(<NetworkStatusBanner />);

    act(() => {
      window.dispatchEvent(
        new CustomEvent("server:connection-state", {
          detail: { waking: true, message: "Waking server… please wait." },
        })
      );
    });

    expect(screen.getByText("Waking server… please wait.")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new CustomEvent("server:connection-state", {
          detail: { waking: false },
        })
      );
    });

    expect(screen.queryByText("Waking server… please wait.")).not.toBeInTheDocument();
  });
});
