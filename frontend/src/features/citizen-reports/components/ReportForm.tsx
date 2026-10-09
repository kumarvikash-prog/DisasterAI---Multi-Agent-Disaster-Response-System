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
import styles from "../citizen-reports.module.css";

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
    <form className={styles.formCard} onSubmit={handleSubmit} noValidate>
      <div className={styles.titleArea}>
        <div className="flex items-center justify-between">
          <h2 className={styles.heading}>Emergency details</h2>
          <span className="text-xs text-slate-400 font-medium">* Required</span>
        </div>
        <p className={styles.subheading}>
          Provide emergency details to alert disaster response authorities.
        </p>
      </div>

      {apiError && <div className={styles.bannerError}>{apiError}</div>}

      {/* Emergency Type Selection */}
      <div className={styles.formGroup}>
        <label className={styles.label}>
          <span>
            Emergency type
            <span className={styles.requiredStar}>*</span>
          </span>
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
                className={`flex items-center justify-between p-3 rounded-xl border text-sm font-medium transition-all ${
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
      <div className={styles.locationSection}>
        <div className={styles.locationTopRow}>
          <label className={styles.label}>
            <span>
              Emergency location
              <span className={styles.requiredStar}>*</span>
            </span>
          </label>
          <button
            type="button"
            id="use-my-location-btn"
            className={styles.geoButton}
            onClick={handleUseMyLocation}
            disabled={isPending || isLocating}
          >
            {isLocating ? "Acquiring GPS..." : "📍 Use my location"}
          </button>
        </div>

        {geoError && <div className={styles.geoError}>{geoError}</div>}

        {/* Location Text Field */}
        <div className={styles.formGroup}>
          <input
            id="report-location-text"
            name="locationText"
            type="text"
            maxLength={300}
            className={styles.input}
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
        <div className={styles.coordsGrid}>
          <div className={styles.formGroup}>
            <label htmlFor="report-latitude" className={styles.label}>
              Latitude (-90 to 90)<span className={styles.requiredStar}>*</span>
            </label>
            <input
              id="report-latitude"
              name="latitude"
              type="number"
              step="any"
              className={`${styles.input} ${errors.latitude ? styles.inputError : ""}`}
              placeholder="e.g. 23.259933"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              disabled={isPending}
              required
            />
            {errors.latitude && (
              <span className={styles.errorText}>{errors.latitude}</span>
            )}
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="report-longitude" className={styles.label}>
              Longitude (-180 to 180)<span className={styles.requiredStar}>*</span>
            </label>
            <input
              id="report-longitude"
              name="longitude"
              type="number"
              step="any"
              className={`${styles.input} ${errors.longitude ? styles.inputError : ""}`}
              placeholder="e.g. 77.412615"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              disabled={isPending}
              required
            />
            {errors.longitude && (
              <span className={styles.errorText}>{errors.longitude}</span>
            )}
          </div>
        </div>
      </div>

      {/* Description Field */}
      <div className={styles.formGroup}>
        <label htmlFor="report-description" className={styles.label}>
          <span>
            What is happening?
            <span className={styles.requiredStar}>*</span>
          </span>
          <span
            className={
              descTrimmedLen > 2000 ? styles.charCountOver : styles.charCount
            }
          >
            {descTrimmedLen}/2000
          </span>
        </label>
        <textarea
          id="report-description"
          name="description"
          className={`${styles.textarea} ${errors.description ? styles.inputError : ""}`}
          placeholder="Describe the situation, hazards observed, immediate dangers, or trapped individuals (min 10 characters)..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isPending}
          required
        />
        {errors.description && (
          <span className={styles.errorText}>{errors.description}</span>
        )}
        <p className="text-xs text-slate-500">
          Useful details help the authority assess the situation and dispatch appropriate units.
        </p>
      </div>

      {/* People Affected Field */}
      <div className={styles.formGroup}>
        <label htmlFor="report-people-count" className={styles.label}>
          <span>People affected (approx.)</span>
          <span className={styles.optionalBadge}>(Optional)</span>
        </label>
        <input
          id="report-people-count"
          name="peopleCount"
          type="number"
          min="0"
          max="100000"
          step="1"
          className={`${styles.input} ${errors.peopleCount ? styles.inputError : ""}`}
          placeholder="e.g. 0, 5, 20 (leave empty if unknown)"
          value={peopleCount}
          onChange={(e) => setPeopleCount(e.target.value)}
          disabled={isPending}
        />
        {errors.peopleCount && (
          <span className={styles.errorText}>{errors.peopleCount}</span>
        )}
        <p className="text-xs text-slate-500">
          An estimate is fine. Minimum 0. Leave empty if unknown.
        </p>
      </div>

      {/* Form Submission Actions */}
      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs text-slate-400">
          Submitting sends your report for assessment. It does not confirm dispatch.
        </p>
        <div className={styles.formActions}>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={onCancel}
            disabled={isPending}
          >
            Cancel
          </button>
          <button
            type="submit"
            id="report-submit-btn"
            className={styles.submitBtn}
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
