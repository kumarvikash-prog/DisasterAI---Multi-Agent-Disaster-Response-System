/**
 * Real Geographic Incident Map for Bhopal, Madhya Pradesh.
 * Integrates Leaflet with OpenStreetMap tiles to show live incidents,
 * response units, and hospitals with priority indicators and layer controls.
 */

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import type { AuthorityIncident } from "./types";
import { resourcesApi } from "../resources/api";
import { hospitalsApi } from "../hospitals/api";
import type { ResourcePublic } from "../resources/types";
import type { HospitalPublic } from "../hospitals/types";

interface LiveIncidentMapProps {
  incidents: AuthorityIncident[];
  selectedIncidentId?: string | null;
  onSelectIncident?: (incident: AuthorityIncident) => void;
  className?: string;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

const BHOPAL_CENTER: [number, number] = [23.2599, 77.4126];
const INITIAL_ZOOM = 12;

const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
const DEFAULT_MAX_ZOOM = 19;

function getPriorityColor(priority?: string | null): string {
  switch (priority?.toUpperCase()) {
    case "CRITICAL":
      return "#ef4444"; // red-500
    case "HIGH":
      return "#f97316"; // orange-500
    case "MEDIUM":
      return "#eab308"; // yellow-500
    case "LOW":
      return "#22c55e"; // green-500
    default:
      return "#3b82f6"; // blue-500
  }
}

function getUnitTypeLetter(type: string): string {
  switch (type.toUpperCase()) {
    case "AMBULANCE":
      return "A";
    case "FIRE_TRUCK":
      return "F";
    case "RESCUE_TEAM":
      return "R";
    case "MEDICAL_TEAM":
      return "M";
    default:
      return "U";
  }
}

export function LiveIncidentMap({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  className = "",
  isExpanded = false,
  onToggleExpand,
}: LiveIncidentMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  const incidentsGroupRef = useRef<L.LayerGroup | null>(null);
  const unitsGroupRef = useRef<L.LayerGroup | null>(null);
  const hospitalsGroupRef = useRef<L.LayerGroup | null>(null);
  const linesGroupRef = useRef<L.LayerGroup | null>(null);

  const [units, setUnits] = useState<ResourcePublic[]>([]);
  const [hospitals, setHospitals] = useState<HospitalPublic[]>([]);
  const [tileError, setTileError] = useState(false);

  const [showIncidents, setShowIncidents] = useState(true);
  const [showUnits, setShowUnits] = useState(true);
  const [showHospitals, setShowHospitals] = useState(true);

  // Fetch contextual units and hospitals once on mount
  useEffect(() => {
    let cancelled = false;

    void Promise.all([
      resourcesApi.list().catch(() => [] as ResourcePublic[]),
      hospitalsApi.list().catch(() => [] as HospitalPublic[]),
    ]).then(([resData, hospData]) => {
      if (!cancelled) {
        setUnits(resData);
        setHospitals(hospData);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Initialize Leaflet map instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: BHOPAL_CENTER,
      zoom: INITIAL_ZOOM,
      zoomControl: true,
      attributionControl: true,
    });

    const tileUrl = import.meta.env.VITE_MAP_TILE_URL || DEFAULT_TILE_URL;
    const attribution = import.meta.env.VITE_MAP_ATTRIBUTION || DEFAULT_ATTRIBUTION;
    const maxZoom = Number(import.meta.env.VITE_MAP_MAX_ZOOM) || DEFAULT_MAX_ZOOM;

    const tileLayer = L.tileLayer(tileUrl, {
      maxZoom,
      attribution,
      referrerPolicy: "strict-origin-when-cross-origin",
      crossOrigin: true,
    });

    tileLayer.on("tileerror", () => {
      setTileError(true);
    });

    tileLayer.addTo(map);

    linesGroupRef.current = L.layerGroup().addTo(map);
    hospitalsGroupRef.current = L.layerGroup().addTo(map);
    unitsGroupRef.current = L.layerGroup().addTo(map);
    incidentsGroupRef.current = L.layerGroup().addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Invalidate map size on layout or container size changes
  useEffect(() => {
    if (!mapRef.current) return;
    const timer = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [isExpanded]);

  // Update map layers and markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const linesGroup = linesGroupRef.current;
    const hospGroup = hospitalsGroupRef.current;
    const unitsGroup = unitsGroupRef.current;
    const incGroup = incidentsGroupRef.current;

    if (!linesGroup || !hospGroup || !unitsGroup || !incGroup) return;

    linesGroup.clearLayers();
    hospGroup.clearLayers();
    unitsGroup.clearLayers();
    incGroup.clearLayers();

    const selectedIncident = incidents.find((i) => i.id === selectedIncidentId);

    // 1. Connection lines from selected incident
    if (showIncidents && selectedIncident) {
      const incPos: [number, number] = [selectedIncident.latitude, selectedIncident.longitude];

      // Draw connection lines to recommended or assigned units
      const targetUnitIds = new Set<string>();
      if (selectedIncident.activeRecommendation?.selected_units) {
        selectedIncident.activeRecommendation.selected_units.forEach((u) => targetUnitIds.add(u.id));
      }
      if (selectedIncident.assigned_resources) {
        selectedIncident.assigned_resources.forEach((u) => targetUnitIds.add(u.id));
      }

      units.forEach((unit) => {
        if (targetUnitIds.has(unit.id)) {
          const isAssigned = selectedIncident.status === "DISPATCHED" || selectedIncident.status === "RESOLVED";
          const line = L.polyline([incPos, [unit.home_latitude, unit.home_longitude]], {
            color: isAssigned ? "#245BD7" : "#0d9488",
            weight: 2.5,
            dashArray: isAssigned ? undefined : "6, 6",
            opacity: 0.85,
            interactive: false,
          });
          linesGroup.addLayer(line);
        }
      });

      // Destination hospital connection line if ambulance requested
      if (hospitals.length > 0 && (selectedIncident.required_resources?.AMBULANCE ?? 0) > 0) {
        const sortedHosp = [...hospitals]
          .filter((h) => h.available_beds > 0)
          .sort((a, b) => {
            const da = (a.latitude - incPos[0]) ** 2 + (a.longitude - incPos[1]) ** 2;
            const db = (b.latitude - incPos[0]) ** 2 + (b.longitude - incPos[1]) ** 2;
            return da - db;
          });

        if (sortedHosp.length > 0) {
          const nearest = sortedHosp[0];
          const hLine = L.polyline([incPos, [nearest.latitude, nearest.longitude]], {
            color: "#64748b",
            weight: 2,
            dashArray: "4, 4",
            opacity: 0.8,
            interactive: false,
          });
          linesGroup.addLayer(hLine);
        }
      }
    }

    // 2. Hospitals layer
    if (showHospitals) {
      hospitals.forEach((hosp) => {
        const icon = L.divIcon({
          className: "leaflet-div-icon",
          html: `<div class="w-6 h-6 rounded-full bg-white border-2 border-slate-600 text-slate-700 shadow-md flex items-center justify-center font-bold text-xs hover:scale-110 transition-transform">
            <span>+</span>
          </div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const marker = L.marker([hosp.latitude, hosp.longitude], { icon });
        marker.bindTooltip(
          `<div class="p-1 font-sans text-xs">
            <strong class="text-slate-900 block font-semibold">${hosp.name}</strong>
            <span class="text-slate-600">${hosp.available_beds} / ${hosp.total_beds} beds free · ${hosp.icu_available} ICU</span>
          </div>`,
          { direction: "top", offset: [0, -10] }
        );
        hospGroup.addLayer(marker);
      });
    }

    // 3. Response units layer
    if (showUnits) {
      units.forEach((unit) => {
        const isBusy = unit.status === "ASSIGNED";
        const icon = L.divIcon({
          className: "leaflet-div-icon",
          html: `<div class="w-6 h-6 rounded-md ${
            isBusy ? "bg-slate-200 border-slate-400 text-slate-500 opacity-60" : "bg-white border-blue-600 text-blue-700 shadow-md"
          } border-2 flex items-center justify-center font-bold text-[11px] font-mono hover:scale-110 transition-transform">
            ${getUnitTypeLetter(unit.type)}
          </div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const marker = L.marker([unit.home_latitude, unit.home_longitude], { icon });
        marker.bindTooltip(
          `<div class="p-1 font-sans text-xs">
            <strong class="text-slate-900 block font-semibold">${unit.call_sign}</strong>
            <span class="text-slate-600">${unit.type} · ${unit.home_base_name}</span><br/>
            <span class="${isBusy ? "text-amber-700" : "text-emerald-700"} font-medium">${unit.status}</span>
          </div>`,
          { direction: "top", offset: [0, -10] }
        );
        unitsGroup.addLayer(marker);
      });
    }

    // 4. Incidents layer
    if (showIncidents) {
      incidents.forEach((inc) => {
        const isSelected = inc.id === selectedIncidentId;
        const color = getPriorityColor(inc.effective_priority_level);
        const isCritical = inc.effective_priority_level?.toUpperCase() === "CRITICAL";
        const isPending = inc.status === "PENDING_REVIEW" || inc.status === "SUBMITTED";

        const icon = L.divIcon({
          className: "leaflet-div-icon",
          html: `<div class="relative w-8 h-8 flex items-center justify-center cursor-pointer group">
            ${
              isCritical && isPending
                ? `<span class="absolute inset-0 rounded-full animate-ping opacity-60" style="background-color: ${color}"></span>`
                : ""
            }
            ${
              isSelected
                ? `<span class="absolute -inset-1 rounded-full border-2 border-blue-600 animate-pulse"></span>`
                : ""
            }
            <div class="w-6 h-6 rounded-full border-2 border-white shadow-lg flex items-center justify-center font-bold text-[10px] text-white font-mono transition-transform group-hover:scale-110" style="background-color: ${color}">
              ${(inc.code || "").replace("INC-", "").slice(-3)}
            </div>
          </div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const marker = L.marker([inc.latitude, inc.longitude], {
          icon,
          zIndexOffset: isSelected ? 500 : 100,
        });

        marker.bindTooltip(
          `<div class="p-1 font-sans text-xs">
            <div class="font-bold text-slate-900">${inc.code}</div>
            <div class="text-slate-600">${inc.location_text || `${inc.latitude.toFixed(3)}, ${inc.longitude.toFixed(3)}`}</div>
            <div class="text-[11px] font-semibold mt-0.5" style="color: ${color}">
              Priority: ${inc.effective_priority_level || "Pending"} · ${inc.status}
            </div>
          </div>`,
          { direction: "top", offset: [0, -12] }
        );

        marker.on("click", () => {
          if (onSelectIncident) {
            onSelectIncident(inc);
          }
        });

        incGroup.addLayer(marker);
      });
    }

    // Smoothly pan to selected incident if specified
    if (selectedIncident) {
      map.panTo([selectedIncident.latitude, selectedIncident.longitude], {
        animate: true,
        duration: 0.6,
      });
    }
  }, [
    incidents,
    units,
    hospitals,
    selectedIncidentId,
    showIncidents,
    showUnits,
    showHospitals,
    onSelectIncident,
  ]);

  return (
    <div className={`relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 ${className}`}>
      {/* Real interactive Leaflet Map viewport */}
      <div ref={containerRef} className="w-full h-full min-h-[260px] z-0" />

      {/* Tile loading fallback notice */}
      {tileError && (
        <div className="absolute top-3 left-3 z-[1000] bg-red-600/90 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-md backdrop-blur">
          Map tiles unavailable. Please check your connection.
        </div>
      )}

      {/* Floating Layer Controls (Top Right) */}
      <div className="absolute top-2.5 right-2.5 z-[1000] bg-white/90 backdrop-blur border border-slate-200 rounded-lg p-1.5 shadow-sm text-xs flex flex-col gap-1 text-slate-700">
        <label className="flex items-center gap-1.5 cursor-pointer px-1.5 py-0.5 hover:bg-slate-100 rounded">
          <input
            type="checkbox"
            checked={showIncidents}
            onChange={(e) => setShowIncidents(e.target.checked)}
            className="accent-blue-600 rounded"
          />
          <span className="font-medium text-[11px]">Incidents ({incidents.length})</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer px-1.5 py-0.5 hover:bg-slate-100 rounded">
          <input
            type="checkbox"
            checked={showUnits}
            onChange={(e) => setShowUnits(e.target.checked)}
            className="accent-blue-600 rounded"
          />
          <span className="font-medium text-[11px]">Units ({units.length})</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer px-1.5 py-0.5 hover:bg-slate-100 rounded">
          <input
            type="checkbox"
            checked={showHospitals}
            onChange={(e) => setShowHospitals(e.target.checked)}
            className="accent-blue-600 rounded"
          />
          <span className="font-medium text-[11px]">Hospitals ({hospitals.length})</span>
        </label>
      </div>

      {/* Bottom overlay: Straight-line connection indicator & Expand button */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 z-[1000] flex items-center justify-between pointer-events-none">
        <span className="bg-white/90 backdrop-blur border border-slate-200 text-slate-600 text-[10px] font-medium px-2 py-0.5 rounded-md shadow-xs pointer-events-auto">
          Straight-line estimates · Not road routes
        </span>

        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="bg-white/95 hover:bg-white text-blue-600 hover:text-blue-700 font-semibold text-xs border border-slate-200 px-2.5 py-1 rounded-md shadow-xs transition-colors pointer-events-auto cursor-pointer"
          >
            {isExpanded ? "Collapse map ↙" : "Expand map ↗"}
          </button>
        )}
      </div>
    </div>
  );
}
