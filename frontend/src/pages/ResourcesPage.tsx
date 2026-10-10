import { useMemo, useState } from "react";
import {
  ResourceSummaryCards,
  ResourceTable,
  useResources,
  useResourceSummary,
  useResourceAssignments,
  type ResourceFilters,
} from "../features/resources";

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

  const { data: assignmentData } = useResourceAssignments();

  const assignments = useMemo(() => {
    if (!assignmentData) return undefined;
    return {
      ...assignmentData.assignmentsByResourceId,
      ...assignmentData.assignmentsByCallSign,
    };
  }, [assignmentData]);

  return (
    <div className="w-full flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172B45] tracking-tight mb-1">Emergency Response Fleet</h1>
        <p className="text-sm text-slate-500">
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
        assignments={assignments}
      />
    </div>
  );
}

