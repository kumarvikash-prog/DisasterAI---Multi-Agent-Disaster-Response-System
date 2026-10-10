/**
 * Citizen emergency report submission form.
 *
 * Implements:
 * - Stable per-form-instance Idempotency-Key (preserved across retries)
 * - Browser Geolocation with friendly error fallbacks (does not block manual input)
 * - Strict client-side validation (10-2000 chars description, 0-100k people_count)
 * - Preservation of people_count=0 vs blank=null
 * - Disabled submit state while submission is pending
 * - Form draft preservation upon submission error for safe idempotency retry
 */

import { useState } from "react";
import { useSubmitReport } from "../hooks/useCitizenReports";
import type { ReportResponse } from "../types";
import {
  FlameIcon,
  CarIcon,
  WavesIcon,
  Building2Icon,
  HeartPulseIcon,
  EllipsisIcon,
  SendIcon,
} from "../../../shared/components/icons";

interface ReportFormProps {
  onSuccess: (report: ReportResponse) => void;
  onCancel: () => void;
  initialCategory?: string;
}

const EMERGENCY_TYPES = [
  { id: "fire", label: "Fire", icon: FlameIcon },
  { id: "accident", label: "Road Accident", icon: CarIcon },
  { id: "flood", label: "Flood", icon: WavesIcon },
  { id: "collapse", label: "Building Collapse", icon: Building2Icon },
  { id: "medical", label: "Medical Emergency", icon: HeartPulseIcon },
  { id: "other", label: "Other", icon: EllipsisIcon },
] as const;

export function ReportForm({ onSuccess, onCancel, initialCategory }: ReportFormProps) {
  // Stable Idempotency-Key generated once per form instance
  const [idempotencyKey] = useState<string>(() => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  });

  const [selectedType, setSelectedType] = useState<string>(() => {
    if (!initialCategory) return "";
    const matched = EMERGENCY_TYPES.find((t) =>
      t.label.toLowerCase().includes(initialCategory.toLowerCase()) ||
      t.id.toLowerCase() === initialCategory.toLowerCase()
    );
    return matched ? matched.id : "";
  });

  // Form fields
  const [description, setDescription] = useState("");
  const [peopleCount, setPeopleCount] = useState<string>("");
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");
  const [locationText, setLocationText] = useState("");
  const [locationConfirmed, setLocationConfirmed] = useState(false);

  // Geolocation UI states
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Validation error states
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const { mutate: submitReport, isPending } = useSubmitReport();

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not supported by your browser. Please enter coordinates manually.");
      return;
    }

    setIsLocating(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocationConfirmed(true);
        setErrors((prev) => {
          const next = { ...prev };
          delete next.latitude;
          delete next.longitude;
          return next;
        });
      },
      (err) => {
        setIsLocating(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGeoError("Location permission denied. Please enter coordinates manually.");
            break;
          case err.POSITION_UNAVAILABLE:
            setGeoError("Location information unavailable. Please enter coordinates manually.");
            break;
          case err.TIMEOUT:
            setGeoError("Location request timed out. Please enter coordinates manually.");
            break;
          default:
            setGeoError("Unable to acquire location. Please enter coordinates manually.");
            break;
        }
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  };

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};

    const trimmedDesc = description.trim();
    if (trimmedDesc.length < 10) {
      nextErrors.description = "Description must be at least 10 characters long.";
    } else if (trimmedDesc.length > 2000) {
      nextErrors.description = "Description must not exceed 2000 characters.";
    }

    if (peopleCount.trim() !== "") {
      const parsedPeople = Number(peopleCount);
      if (
        isNaN(parsedPeople) ||
        !Number.isInteger(parsedPeople) ||
        peopleCount.includes(".")
      ) {
        nextErrors.peopleCount = "People affected must be a whole integer.";
      } else if (parsedPeople < 0) {
        nextErrors.peopleCount = "People affected cannot be negative.";
      } else if (parsedPeople > 100000) {
        nextErrors.peopleCount = "People affected cannot exceed 100,000.";
      }
    }

    const latNum = parseFloat(latitude);
    if (latitude.trim() === "" || isNaN(latNum) || latNum < -90 || latNum > 90) {
      nextErrors.latitude = "Valid latitude between -90 and 90 is required.";
    }

    const lngNum = parseFloat(longitude);
    if (longitude.trim() === "" || isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      nextErrors.longitude = "Valid longitude between -180 and 180 is required.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);

    if (!validate()) {
      return;
    }

    // Preserve people_count distinction: blank -> null, "0" -> 0
    let parsedPeopleCount: number | null = null;
    if (peopleCount.trim() !== "") {
      parsedPeopleCount = parseInt(peopleCount, 10);
    }

    submitReport(
      {
        data: {
          description: description.trim(),
          people_count: parsedPeopleCount,
          latitude: parseFloat(latitude),
          longitude: parseFloat(longitude),
          location_text: locationText.trim() ? locationText.trim() : null,
        },
        idempotencyKey,
      },
      {
        onSuccess: (report) => {
          onSuccess(report);
        },
        onError: (err) => {
          setApiError(
            err.message || "Failed to submit emergency report. You may retry safely.",
          );
        },
      },
    );
  };

  const descTrimmedLen = description.trim().length;

  return (
    <form className="bg-white border border-[#DFE6EF] rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-6" onSubmit={handleSubmit} noValidate>
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#172B45]">Emergency details</h2>
          <span className="text-xs text-slate-400 font-medium">* Required</span>
        </div>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Provide emergency details to alert disaster response authorities.
        </p>
      </div>

      {apiError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium" role="alert">
          {apiError}
        </div>
      )}

      {/* Emergency Type Selection */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
          Emergency type <span className="text-red-500">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {EMERGENCY_TYPES.map((type) => {
            const Icon = type.icon;
            const isSelected = selectedType === type.id;
            return (
              <button
                key={type.id}
                type="button"
                onClick={() => setSelectedType(type.id)}
                className={`flex items-center justify-between p-3 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                  isSelected
                    ? "bg-blue-50/80 border-blue-500 text-blue-700 shadow-sm"
                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50/60"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={isSelected ? "text-blue-600" : "text-slate-500"}>
                    <Icon size={18} />
                  </span>
                  <span>{type.label}</span>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    isSelected ? "border-blue-600 bg-blue-600" : "border-slate-300"
                  }`}
                >
                  {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Location Section */}
      <div className="bg-slate-50/70 border border-[#DFE6EF] rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            Emergency location <span className="text-red-500">*</span>
          </label>
          <button
            type="button"
            id="use-my-location-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold rounded-lg hover:bg-blue-100 transition-colors cursor-pointer disabled:opacity-50"
            onClick={handleUseMyLocation}
            disabled={isPending || isLocating}
          >
            {isLocating ? "Acquiring GPS..." : "📍 Use my location"}
          </button>
        </div>

        {geoError && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            {geoError}
          </div>
        )}

        {/* Location Text Field */}
        <div>
          <input
            id="report-location-text"
            name="locationText"
            type="text"
            maxLength={300}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFE6EF] bg-white text-[#172B45] text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all disabled:bg-slate-100"
            placeholder="Enter a street, landmark or area (e.g. Near Central Metro Station)"
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
            disabled={isPending}
          />
        </div>

        <p className="text-xs text-slate-500 -mt-1">
          Use GPS with your permission, or enter coordinates manually below.
        </p>

        {/* Confirmation Checkbox */}
        <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none bg-white p-2.5 rounded-lg border border-slate-200">
          <input
            type="checkbox"
            checked={locationConfirmed}
            onChange={(e) => setLocationConfirmed(e.target.checked)}
            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>I confirm this is the emergency location.</span>
        </label>

        {/* Lat / Long Coordinates Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="report-latitude" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Latitude (-90 to 90)<span className="text-red-500">*</span>
            </label>
            <input
              id="report-latitude"
              name="latitude"
              type="number"
              step="any"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-[#172B45] text-sm bg-white focus:outline-none focus:ring-2 transition-all disabled:bg-slate-100 ${
                errors.latitude ? "border-red-400 focus:ring-red-400/30" : "border-[#DFE6EF] focus:ring-blue-600"
              }`}
              placeholder="e.g. 23.259933"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              disabled={isPending}
              required
            />
            {errors.latitude && (
              <span className="text-xs text-red-600 font-medium mt-1 block">{errors.latitude}</span>
            )}
          </div>

          <div>
            <label htmlFor="report-longitude" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Longitude (-180 to 180)<span className="text-red-500">*</span>
            </label>
            <input
              id="report-longitude"
              name="longitude"
              type="number"
              step="any"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-[#172B45] text-sm bg-white focus:outline-none focus:ring-2 transition-all disabled:bg-slate-100 ${
                errors.longitude ? "border-red-400 focus:ring-red-400/30" : "border-[#DFE6EF] focus:ring-blue-600"
              }`}
              placeholder="e.g. 77.412615"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              disabled={isPending}
              required
            />
            {errors.longitude && (
              <span className="text-xs text-red-600 font-medium mt-1 block">{errors.longitude}</span>
            )}
          </div>
        </div>
      </div>

      {/* Description Field */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="report-description" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            What is happening? <span className="text-red-500">*</span>
          </label>
          <span className={`text-xs ${descTrimmedLen > 2000 ? "text-red-600 font-bold" : "text-slate-400"}`}>
            {descTrimmedLen}/2000
          </span>
        </div>
        <textarea
          id="report-description"
          name="description"
          className={`w-full px-3.5 py-2.5 rounded-xl border text-[#172B45] text-sm bg-white focus:outline-none focus:ring-2 transition-all min-h-[120px] resize-y disabled:bg-slate-100 ${
            errors.description ? "border-red-400 focus:ring-red-400/30" : "border-[#DFE6EF] focus:ring-blue-600"
          }`}
          placeholder="Describe the situation, hazards observed, immediate dangers, or trapped individuals (min 10 characters)..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isPending}
          required
        />
        {errors.description && (
          <span className="text-xs text-red-600 font-medium mt-1 block">{errors.description}</span>
        )}
        <p className="text-xs text-slate-500 mt-1">
          Useful details help the authority assess the situation and dispatch appropriate units.
        </p>
      </div>

      {/* People Affected Field */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="report-people-count" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
            People affected (approx.)
          </label>
          <span className="text-xs text-slate-400 font-normal">(Optional)</span>
        </div>
        <input
          id="report-people-count"
          name="peopleCount"
          type="number"
          min="0"
          max="100000"
          step="1"
          className={`w-full px-3.5 py-2.5 rounded-xl border text-[#172B45] text-sm bg-white focus:outline-none focus:ring-2 transition-all disabled:bg-slate-100 ${
            errors.peopleCount ? "border-red-400 focus:ring-red-400/30" : "border-[#DFE6EF] focus:ring-blue-600"
          }`}
          placeholder="e.g. 0, 5, 20 (leave empty if unknown)"
          value={peopleCount}
          onChange={(e) => setPeopleCount(e.target.value)}
          disabled={isPending}
        />
        {errors.peopleCount && (
          <span className="text-xs text-red-600 font-medium mt-1 block">{errors.peopleCount}</span>
        )}
        <p className="text-xs text-slate-500 mt-1">
          An estimate is fine. Minimum 0. Leave empty if unknown.
        </p>
      </div>

      {/* Form Submission Actions */}
      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs text-slate-400">
          Submitting sends your report for assessment. It does not confirm dispatch.
        </p>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            className="px-4 py-2.5 rounded-xl border border-[#DFE6EF] bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            onClick={onCancel}
            disabled={isPending}
          >
            Cancel
          </button>
          <button
            type="submit"
            id="report-submit-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-semibold rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-50"
            disabled={isPending}
          >
            <SendIcon size={16} />
            <span>{isPending ? "Submitting Report..." : "Submit Emergency Report"}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
