import {
  RESOURCE_TYPE_ICONS,
  RESOURCE_TYPE_LABELS,
  type ResourceFilters,
  type ResourcePublic,
  type ResourceStatus,
  type ResourceType,
} from "../types";
import styles from "../resources.module.css";

interface ResourceTableProps {
  resources: ResourcePublic[] | undefined;
  isLoading: boolean;
  error: Error | null;
  filters: ResourceFilters;
  onFilterChange: (filters: ResourceFilters) => void;
  onRetry: () => void;
}

export function ResourceTable({
  resources,
  isLoading,
  error,
  filters,
  onFilterChange,
  onRetry,
}: ResourceTableProps) {
  const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFilterChange({
      ...filters,
      type: e.target.value as ResourceType | "",
    });
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    onFilterChange({
      ...filters,
      status: e.target.value as ResourceStatus | "",
    });
  };

  return (
    <div className={styles.tableContainer}>
      <div className={styles.tableToolbar}>
        <div className={styles.filterGroup}>
          <select
            id="resource-type-filter"
            aria-label="Filter by resource type"
            className={styles.filterSelect}
            value={filters.type ?? ""}
            onChange={handleTypeChange}
          >
            <option value="">All Resource Types</option>
            <option value="AMBULANCE">Ambulance</option>
            <option value="FIRE_TRUCK">Fire Truck</option>
            <option value="RESCUE_TEAM">Rescue Team</option>
            <option value="MEDICAL_TEAM">Medical Team</option>
          </select>

          <select
            id="resource-status-filter"
            aria-label="Filter by availability status"
            className={styles.filterSelect}
            value={filters.status ?? ""}
            onChange={handleStatusChange}
          >
            <option value="">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="ASSIGNED">Assigned</option>
          </select>
        </div>

        <div className={styles.tableCount}>
          {resources ? `${resources.length} unit${resources.length === 1 ? "" : "s"}` : "--"}
        </div>
      </div>

      {isLoading && (
        <div className={styles.stateBanner}>
          <div className={styles.stateIcon}>⏳</div>
          <div className={styles.stateTitle}>Loading Emergency Units...</div>
          <div className={styles.stateSub}>Fetching response vehicles and teams from dispatch.</div>
        </div>
      )}

      {error && !isLoading && (
        <div className={styles.stateBanner}>
          <div className={styles.stateIcon}>⚠️</div>
          <div className={styles.stateTitle}>Failed to Load Resources</div>
          <div className={styles.stateSub}>{error.message || "An unexpected error occurred."}</div>
          <button className={styles.retryBtn} onClick={onRetry}>
            Retry Request
          </button>
        </div>
      )}

      {!isLoading && !error && (!resources || resources.length === 0) && (
        <div className={styles.stateBanner}>
          <div className={styles.stateIcon}>🔍</div>
          <div className={styles.stateTitle}>No Response Units Found</div>
          <div className={styles.stateSub}>
            No units match the selected filters or no emergency resources are currently registered.
          </div>
        </div>
      )}

      {!isLoading && !error && resources && resources.length > 0 && (
        <div className={styles.tableWrapper}>
          <table className={styles.table} aria-label="Emergency response resources table">
            <thead>
              <tr>
                <th>Call Sign</th>
                <th>Type</th>
                <th>Home Base Station</th>
                <th>Coordinates</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {resources.map((r) => {
                const typeLabel = RESOURCE_TYPE_LABELS[r.type] ?? r.type;
                const typeIcon = RESOURCE_TYPE_ICONS[r.type] ?? "🚑";
                const isAvailable = r.status === "AVAILABLE";

                return (
                  <tr key={r.id}>
                    <td>
                      <span className={styles.callSign}>{r.call_sign}</span>
                    </td>
                    <td>
                      <span>
                        <span style={{ marginRight: "0.35rem" }}>{typeIcon}</span>
                        {typeLabel}
                      </span>
                    </td>
                    <td className={styles.baseLocation}>{r.home_base_name}</td>
                    <td className={styles.coordinates}>
                      {r.home_latitude.toFixed(4)}, {r.home_longitude.toFixed(4)}
                    </td>
                    <td>
                      <span
                        className={`${styles.statusBadge} ${
                          isAvailable ? styles.statusAvailable : styles.statusAssigned
                        }`}
                      >
                        <span>{isAvailable ? "●" : "◼"}</span>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
