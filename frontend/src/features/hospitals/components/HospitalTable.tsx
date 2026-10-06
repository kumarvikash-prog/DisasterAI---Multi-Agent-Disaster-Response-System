import { useState } from "react";
import type { HospitalPublic } from "../types";
import { formatRelativeTime } from "../utils/formatTime";
import { HospitalEditModal } from "./HospitalEditModal";
import styles from "../hospitals.module.css";

interface HospitalTableProps {
  hospitals: HospitalPublic[] | undefined;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
}

export function HospitalTable({
  hospitals,
  isLoading,
  error,
  onRetry,
}: HospitalTableProps) {
  const [selectedHospital, setSelectedHospital] = useState<HospitalPublic | null>(null);

  // If a hospital is being edited and the list is updated, keep selectedHospital synchronized
  const activeHospital = selectedHospital
    ? hospitals?.find((h) => h.id === selectedHospital.id) ?? selectedHospital
    : null;

  return (
    <div className={styles.tableContainer}>
      <div className={styles.tableToolbar}>
        <span className={styles.tableTitle}>Designated Medical Facilities</span>
        <span className={styles.tableCount}>
          {hospitals ? `${hospitals.length} hospital${hospitals.length === 1 ? "" : "s"}` : "--"}
        </span>
      </div>

      {isLoading && (
        <div className={styles.stateBanner}>
          <div className={styles.stateIcon}>⏳</div>
          <div className={styles.stateTitle}>Loading Hospital Facilities...</div>
          <div className={styles.stateSub}>Fetching regional medical center bed capacities and status.</div>
        </div>
      )}

      {error && !isLoading && (
        <div className={styles.stateBanner}>
          <div className={styles.stateIcon}>⚠️</div>
          <div className={styles.stateTitle}>Failed to Load Hospitals</div>
          <div className={styles.stateSub}>{error.message || "An unexpected error occurred."}</div>
          <button className={styles.retryBtn} onClick={onRetry}>
            Retry Request
          </button>
        </div>
      )}

      {!isLoading && !error && (!hospitals || hospitals.length === 0) && (
        <div className={styles.stateBanner}>
          <div className={styles.stateIcon}>🏥</div>
          <div className={styles.stateTitle}>No Hospitals Registered</div>
          <div className={styles.stateSub}>
            No medical centers found in the current jurisdiction.
          </div>
        </div>
      )}

      {!isLoading && !error && hospitals && hospitals.length > 0 && (
        <div className={styles.tableWrapper}>
          <table className={styles.table} aria-label="Hospital facilities and bed capacity table">
            <thead>
              <tr>
                <th>Hospital Name</th>
                <th>Location</th>
                <th>General Beds</th>
                <th>Available Beds</th>
                <th>ICU Total</th>
                <th>ICU Available</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {hospitals.map((h) => {
                const bedRatio = h.total_beds > 0 ? h.available_beds / h.total_beds : 0;
                const icuRatio = h.icu_total > 0 ? h.icu_available / h.icu_total : 0;

                return (
                  <tr key={h.id}>
                    <td>
                      <div className={styles.hospitalName}>{h.name}</div>
                    </td>
                    <td>
                      <div className={styles.coordinates}>
                        {h.latitude.toFixed(4)}, {h.longitude.toFixed(4)}
                      </div>
                    </td>
                    <td>
                      <span className={styles.totalSubtext}>{h.total_beds} beds</span>
                    </td>
                    <td>
                      <div className={styles.capacityCell}>
                        <span
                          className={
                            bedRatio < 0.1
                              ? styles.availCritical
                              : bedRatio < 0.25
                              ? styles.availLow
                              : styles.availHighlight
                          }
                        >
                          {h.available_beds}
                        </span>
                        <span className={styles.totalSubtext}>of {h.total_beds}</span>
                      </div>
                    </td>
                    <td>
                      <span className={styles.totalSubtext}>{h.icu_total} ICU</span>
                    </td>
                    <td>
                      <div className={styles.capacityCell}>
                        <span
                          className={
                            icuRatio < 0.1
                              ? styles.availCritical
                              : icuRatio < 0.25
                              ? styles.availLow
                              : styles.availHighlight
                          }
                        >
                          {h.icu_available}
                        </span>
                        <span className={styles.totalSubtext}>of {h.icu_total}</span>
                      </div>
                    </td>
                    <td>
                      <span className={styles.updatedTime} title={h.updated_at}>
                        {formatRelativeTime(h.updated_at)}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => setSelectedHospital(h)}
                        id={`edit-hospital-${h.id}`}
                      >
                        Edit Capacity
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeHospital && (
        <HospitalEditModal
          hospital={activeHospital}
          isOpen={Boolean(activeHospital)}
          onClose={() => setSelectedHospital(null)}
        />
      )}
    </div>
  );
}
