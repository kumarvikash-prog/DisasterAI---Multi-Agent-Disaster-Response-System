import { render, screen } from "@testing-library/react";
import L from "leaflet";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LiveIncidentMap } from "../features/authority-incidents/LiveIncidentMap";
import type { AuthorityIncident } from "../features/authority-incidents/types";
import * as hospitalsApiModule from "../features/hospitals/api";
import * as resourcesApiModule from "../features/resources/api";

describe("LiveIncidentMap Component", () => {
  const mockIncidents: AuthorityIncident[] = [
    {
      id: "inc-1",
      code: "INC-001",
      status: "DISPATCHED",
      hazard_types: ["FLOOD"],
      urgency: "HIGH",
      risk_flags: [],
      required_resources: {},
      summary: "Flash Flood",
      location_text: "MP Nagar, Bhopal",
      latitude: 23.233,
      longitude: 77.433,
      people_count: 5,
      needs_manual_review: false,
      analysis_attempts: 1,
      priority_level: "CRITICAL",
      created_at: "2026-10-10T10:00:00Z",
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(resourcesApiModule.resourcesApi, "list").mockResolvedValue([]);
    vi.spyOn(hospitalsApiModule.hospitalsApi, "list").mockResolvedValue([]);
  });

  it("configures Leaflet tileLayer with strict-origin-when-cross-origin referrerPolicy and attribution", () => {
    const tileLayerSpy = vi.spyOn(L, "tileLayer");

    render(<LiveIncidentMap incidents={mockIncidents} />);

    expect(tileLayerSpy).toHaveBeenCalledTimes(1);
    const [url, options] = tileLayerSpy.mock.calls[0];

    expect(url).toContain("openstreetmap.org");
    expect(options).toMatchObject({
      referrerPolicy: "strict-origin-when-cross-origin",
      crossOrigin: true,
      maxZoom: 19,
    });
    expect(options?.attribution).toContain("OpenStreetMap");
  });

  it("renders layer controls, expand toggle, and straight-line disclaimer", () => {
    const onToggle = vi.fn();
    render(<LiveIncidentMap incidents={mockIncidents} onToggleExpand={onToggle} />);

    expect(screen.getByText(/Incidents \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Units \(0\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Hospitals \(0\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Straight-line estimates · Not road routes/i)).toBeInTheDocument();
    expect(screen.getByText(/Expand map/i)).toBeInTheDocument();
  });
});
