import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiRequestError } from "../../../shared/api/client";
import { hospitalsApi } from "../api";
import { hospitalQueryKeys, useUpdateHospitalAvailability } from "../hooks/useHospitals";
import type { HospitalPublic } from "../types";

interface HospitalEditModalProps {
  hospital: HospitalPublic;
  isOpen: boolean;
  onClose: () => void;
  onLatestLoaded?: (latest: HospitalPublic) => void;
}

interface ValidationErrors {
  total_beds?: string;
  available_beds?: string;
  icu_total?: string;
  icu_available?: string;
}

export function HospitalEditModal({
  hospital,
  isOpen,
  onClose,
  onLatestLoaded,
}: HospitalEditModalProps) {
  const [totalBeds, setTotalBeds] = useState(hospital.total_beds);
  const [availableBeds, setAvailableBeds] = useState(hospital.available_beds);
  const [icuTotal, setIcuTotal] = useState(hospital.icu_total);
  const [icuAvailable, setIcuAvailable] = useState(hospital.icu_available);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);

  // Keep track of current expected_updated_at (updated if 409 reloads)
  const [currentUpdatedAt, setCurrentUpdatedAt] = useState(hospital.updated_at);

  const queryClient = useQueryClient();
  const updateMutation = useUpdateHospitalAvailability();

  if (!isOpen) return null;

  const validate = (): boolean => {
    const newErrors: ValidationErrors = {};

    if (isNaN(totalBeds) || totalBeds < 0) {
      newErrors.total_beds = "Total beds must be a non-negative integer.";
    }

    if (isNaN(availableBeds) || availableBeds < 0) {
      newErrors.available_beds = "Available beds must be a non-negative integer.";
    } else if (availableBeds > totalBeds) {
      newErrors.available_beds = `Available beds (${availableBeds}) cannot exceed total beds (${totalBeds}).`;
    }

    if (isNaN(icuTotal) || icuTotal < 0) {
      newErrors.icu_total = "ICU total beds must be a non-negative integer.";
    }

    if (isNaN(icuAvailable) || icuAvailable < 0) {
      newErrors.icu_available = "ICU available beds must be a non-negative integer.";
    } else if (icuAvailable > icuTotal) {
      newErrors.icu_available = `ICU available beds (${icuAvailable}) cannot exceed ICU total beds (${icuTotal}).`;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictMessage(null);
    setGeneralError(null);

    if (!validate()) {
      return;
    }

    try {
      await updateMutation.mutateAsync({
        hospitalId: hospital.id,
        update: {
          total_beds: totalBeds,
          available_beds: availableBeds,
          icu_total: icuTotal,
          icu_available: icuAvailable,
          expected_updated_at: currentUpdatedAt,
        },
      });
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiRequestError && (err.status === 409 || err.error.code === "STALE_VERSION")) {
        setConflictMessage(
          "This hospital was updated by another user. The latest data has been loaded. Please review it before saving again.",
        );

        // Fetch latest server data to reload latest values into the form
        try {
          const latestList = await hospitalsApi.list();
          queryClient.setQueryData(hospitalQueryKeys.list(), latestList);
          const fresh = latestList.find((h) => h.id === hospital.id);
          if (fresh) {
            setCurrentUpdatedAt(fresh.updated_at);
            setTotalBeds(fresh.total_beds);
            setAvailableBeds(fresh.available_beds);
            setIcuTotal(fresh.icu_total);
            setIcuAvailable(fresh.icu_available);
            onLatestLoaded?.(fresh);
          }
        } catch {
          void queryClient.invalidateQueries({ queryKey: hospitalQueryKeys.list() });
        }
      } else if (err instanceof ApiRequestError) {
        setGeneralError(err.error.message || "Failed to update hospital capacity.");
      } else {
        setGeneralError("An unexpected error occurred while saving.");
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1A33]/45 backdrop-blur-xs" onClick={() => !updateMutation.isPending && onClose()}>
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-[#DCE2EE] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="edit-hospital-title"
      >
        <div className="px-6 py-4 border-b border-[#DCE2EE] flex items-center justify-between bg-[#F6F8FC]">
          <div>
            <h2 id="edit-hospital-title" className="text-lg font-semibold text-[#0F1A33]">
              Edit Hospital Capacity
            </h2>
            <p className="text-xs text-[#425270] mt-0.5">{hospital.name}</p>
          </div>
          <button
            type="button"
            className="text-[#425270] hover:text-[#0F1A33] p-1.5 rounded-lg hover:bg-[#EAF0FA] transition-colors cursor-pointer"
            onClick={onClose}
            disabled={updateMutation.isPending}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-4">
            {conflictMessage && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3 text-xs" role="alert">
                <span className="text-base shrink-0">⚠️</span>
                <div>
                  <div className="font-semibold">Concurrent Update Detected</div>
                  <div className="mt-0.5">{conflictMessage}</div>
                </div>
              </div>
            )}

            {generalError && (
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B42318] text-xs font-medium" role="alert">
                {generalError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="total-beds-input" className="block text-[11px] font-mono font-semibold text-[#425270] uppercase tracking-wider mb-1.5">
                  Total General Beds
                </label>
                <input
                  id="total-beds-input"
                  type="number"
                  min="0"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-[#0F1A33] text-sm font-mono tabular-nums bg-[#F6F8FC]/60 focus:outline-none focus:ring-2 transition-colors ${
                    errors.total_beds
                      ? "border-[#B42318] focus:ring-[#B42318]/25"
                      : "border-[#DCE2EE] focus:ring-[#E8A33D]/40 focus:border-[#2F49D1]"
                  }`}
                  value={totalBeds}
                  onChange={(e) => setTotalBeds(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.total_beds && <span className="text-xs text-[#B42318] font-medium mt-1 block">{errors.total_beds}</span>}
              </div>

              <div>
                <label htmlFor="available-beds-input" className="block text-[11px] font-mono font-semibold text-[#425270] uppercase tracking-wider mb-1.5">
                  Available General Beds
                </label>
                <input
                  id="available-beds-input"
                  type="number"
                  min="0"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-[#0F1A33] text-sm font-mono tabular-nums bg-[#F6F8FC]/60 focus:outline-none focus:ring-2 transition-colors ${
                    errors.available_beds
                      ? "border-[#B42318] focus:ring-[#B42318]/25"
                      : "border-[#DCE2EE] focus:ring-[#E8A33D]/40 focus:border-[#2F49D1]"
                  }`}
                  value={availableBeds}
                  onChange={(e) => setAvailableBeds(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.available_beds && (
                  <span className="text-xs text-[#B42318] font-medium mt-1 block">{errors.available_beds}</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="icu-total-input" className="block text-[11px] font-mono font-semibold text-[#425270] uppercase tracking-wider mb-1.5">
                  Total ICU Beds
                </label>
                <input
                  id="icu-total-input"
                  type="number"
                  min="0"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-[#0F1A33] text-sm font-mono tabular-nums bg-[#F6F8FC]/60 focus:outline-none focus:ring-2 transition-colors ${
                    errors.icu_total
                      ? "border-[#B42318] focus:ring-[#B42318]/25"
                      : "border-[#DCE2EE] focus:ring-[#E8A33D]/40 focus:border-[#2F49D1]"
                  }`}
                  value={icuTotal}
                  onChange={(e) => setIcuTotal(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.icu_total && <span className="text-xs text-[#B42318] font-medium mt-1 block">{errors.icu_total}</span>}
              </div>

              <div>
                <label htmlFor="icu-available-input" className="block text-[11px] font-mono font-semibold text-[#425270] uppercase tracking-wider mb-1.5">
                  Available ICU Beds
                </label>
                <input
                  id="icu-available-input"
                  type="number"
                  min="0"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-[#0F1A33] text-sm font-mono tabular-nums bg-[#F6F8FC]/60 focus:outline-none focus:ring-2 transition-colors ${
                    errors.icu_available
                      ? "border-[#B42318] focus:ring-[#B42318]/25"
                      : "border-[#DCE2EE] focus:ring-[#E8A33D]/40 focus:border-[#2F49D1]"
                  }`}
                  value={icuAvailable}
                  onChange={(e) => setIcuAvailable(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.icu_available && (
                  <span className="text-xs text-[#B42318] font-medium mt-1 block">{errors.icu_available}</span>
                )}
              </div>
            </div>
          </div>

          <div className="px-6 py-4 bg-[#F6F8FC] border-t border-[#DCE2EE] flex items-center justify-end gap-3">
            <button
              type="button"
              className="px-4 py-2 rounded-xl text-sm font-medium text-[#425270] border border-[#DCE2EE] bg-white hover:bg-[#EAF0FA] transition-colors cursor-pointer"
              onClick={onClose}
              disabled={updateMutation.isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              id="save-hospital-capacity-btn"
              className="px-5 py-2 bg-[#0F1A33] hover:bg-[#1E2F8F] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

