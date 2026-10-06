import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiRequestError } from "../../../shared/api/client";
import { hospitalsApi } from "../api";
import { hospitalQueryKeys, useUpdateHospitalAvailability } from "../hooks/useHospitals";
import type { HospitalPublic } from "../types";
import styles from "../hospitals.module.css";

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
    <div className={styles.modalBackdrop} onClick={() => !updateMutation.isPending && onClose()}>
      <div
        className={styles.modalContent}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="edit-hospital-title"
      >
        <div className={styles.modalHeader}>
          <div>
            <h2 id="edit-hospital-title" className={styles.modalTitle}>
              Edit Hospital Capacity
            </h2>
            <p className={styles.modalSubtitle}>{hospital.name}</p>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            disabled={updateMutation.isPending}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className={styles.modalBody}>
            {conflictMessage && (
              <div className={styles.conflictBanner} role="alert">
                <span className={styles.conflictIcon}>⚠️</span>
                <div className={styles.conflictText}>
                  <div className={styles.conflictTitle}>Concurrent Update Detected</div>
                  <div className={styles.conflictMessage}>{conflictMessage}</div>
                </div>
              </div>
            )}

            {generalError && (
              <div className={styles.generalError} role="alert">
                {generalError}
              </div>
            )}

            <div className={styles.formGrid}>
              <div className={styles.formGroup}>
                <label htmlFor="total-beds-input" className={styles.formLabel}>
                  Total General Beds
                </label>
                <input
                  id="total-beds-input"
                  type="number"
                  min="0"
                  className={`${styles.formInput} ${errors.total_beds ? styles.inputError : ""}`}
                  value={totalBeds}
                  onChange={(e) => setTotalBeds(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.total_beds && <span className={styles.fieldError}>{errors.total_beds}</span>}
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="available-beds-input" className={styles.formLabel}>
                  Available General Beds
                </label>
                <input
                  id="available-beds-input"
                  type="number"
                  min="0"
                  className={`${styles.formInput} ${errors.available_beds ? styles.inputError : ""}`}
                  value={availableBeds}
                  onChange={(e) => setAvailableBeds(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.available_beds && (
                  <span className={styles.fieldError}>{errors.available_beds}</span>
                )}
              </div>
            </div>

            <div className={styles.formGrid}>
              <div className={styles.formGroup}>
                <label htmlFor="icu-total-input" className={styles.formLabel}>
                  Total ICU Beds
                </label>
                <input
                  id="icu-total-input"
                  type="number"
                  min="0"
                  className={`${styles.formInput} ${errors.icu_total ? styles.inputError : ""}`}
                  value={icuTotal}
                  onChange={(e) => setIcuTotal(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.icu_total && <span className={styles.fieldError}>{errors.icu_total}</span>}
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="icu-available-input" className={styles.formLabel}>
                  Available ICU Beds
                </label>
                <input
                  id="icu-available-input"
                  type="number"
                  min="0"
                  className={`${styles.formInput} ${errors.icu_available ? styles.inputError : ""}`}
                  value={icuAvailable}
                  onChange={(e) => setIcuAvailable(parseInt(e.target.value, 10) || 0)}
                  disabled={updateMutation.isPending}
                />
                {errors.icu_available && (
                  <span className={styles.fieldError}>{errors.icu_available}</span>
                )}
              </div>
            </div>
          </div>

          <div className={styles.modalFooter}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onClose}
              disabled={updateMutation.isPending}
            >
              Cancel
            </button>
            <button
              type="submit"
              id="save-hospital-capacity-btn"
              className={styles.saveBtn}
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
