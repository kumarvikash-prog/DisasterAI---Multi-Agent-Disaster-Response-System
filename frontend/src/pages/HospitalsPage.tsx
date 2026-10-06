import { HospitalTable, useHospitals } from "../features/hospitals";
import styles from "../features/hospitals/hospitals.module.css";

export function HospitalsPage() {
  const {
    data: hospitals,
    isLoading,
    error,
    refetch,
  } = useHospitals();

  return (
    <div className={styles.container}>
      <div className={styles.headerRow}>
        <div>
          <h1 className={styles.pageTitle}>Designated Medical Facilities</h1>
          <p className={styles.pageSubtitle}>
            Real-time bed availability and critical care capacity management across regional facilities.
          </p>
        </div>
      </div>

      <HospitalTable
        hospitals={hospitals}
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
      />
    </div>
  );
}
