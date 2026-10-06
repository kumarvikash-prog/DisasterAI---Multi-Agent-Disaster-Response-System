import { useState } from "react";
import {
  ResourceSummaryCards,
  ResourceTable,
  useResources,
  useResourceSummary,
  type ResourceFilters,
} from "../features/resources";
import styles from "../features/resources/resources.module.css";

export function ResourcesPage() {
  const [filters, setFilters] = useState<ResourceFilters>({});

  const {
    data: summary,
    isLoading: isLoadingSummary,
  } = useResourceSummary();

  const {
    data: resources,
    isLoading: isLoadingResources,
    error: resourcesError,
    refetch: refetchResources,
  } = useResources(filters);

  return (
    <div className={styles.container}>
      <div>
        <h1 className={styles.pageTitle}>Emergency Response Fleet</h1>
        <p className={styles.pageSubtitle}>
          Real-time readiness and deployment status of active first-responder units.
        </p>
      </div>

      <ResourceSummaryCards
        summary={summary}
        isLoading={isLoadingSummary}
      />

      <ResourceTable
        resources={resources}
        isLoading={isLoadingResources}
        error={resourcesError}
        filters={filters}
        onFilterChange={setFilters}
        onRetry={() => void refetchResources()}
      />
    </div>
  );
}
