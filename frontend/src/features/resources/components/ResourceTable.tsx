import { Link, useInRouterContext } from "react-router-dom";
import {
  RESOURCE_TYPE_ICONS,
  RESOURCE_TYPE_LABELS,
  type ResourceAssignmentInfo,
  type ResourceFilters,
  type ResourcePublic,
  type ResourceStatus,
  type ResourceType,
} from "../types";

interface ResourceTableProps {
  resources: ResourcePublic[] | undefined;
  isLoading: boolean;
  error: Error | null;
  filters: ResourceFilters;
  onFilterChange: (filters: ResourceFilters) => void;
  onRetry: () => void;
  assignments?: Record<string, ResourceAssignmentInfo>;
}

export function ResourceTable({
  resources,
  isLoading,
  error,
  filters,
  onFilterChange,
  onRetry,
  assignments,
}: ResourceTableProps) {
  const inRouter = useInRouterContext();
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
    <div className="bg-white border border-[#DFE6EF] rounded-2xl overflow-hidden flex flex-col shadow-sm">
      <div className="p-4 sm:px-6 flex items-center justify-between flex-wrap gap-4 bg-slate-50 border-b border-[#DFE6EF]">
        <div className="flex items-center gap-3 flex-wrap">
          <select
            id="resource-type-filter"
            aria-label="Filter by resource type"
            className="bg-white border border-[#DFE6EF] rounded-xl text-[#172B45] px-3 py-2 text-sm outline-none cursor-pointer focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition-colors shadow-sm"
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
            className="bg-white border border-[#DFE6EF] rounded-xl text-[#172B45] px-3 py-2 text-sm outline-none cursor-pointer focus:border-blue-600 focus:ring-1 focus:ring-blue-600 transition-colors shadow-sm"
            value={filters.status ?? ""}
            onChange={handleStatusChange}
          >
            <option value="">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="ASSIGNED">Assigned</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-slate-500">
          {resources ? `${resources.length} unit${resources.length === 1 ? "" : "s"}` : "--"}
        </div>
      </div>

      {isLoading && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2">
          <div className="text-3xl">⏳</div>
          <div className="text-base font-bold text-[#172B45]">Loading Emergency Units...</div>
          <div className="text-sm text-slate-500">Fetching response vehicles and teams from dispatch.</div>
        </div>
      )}

      {error && !isLoading && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2">
          <div className="text-3xl">⚠️</div>
          <div className="text-base font-bold text-red-600">Failed to Load Resources</div>
          <div className="text-sm text-slate-500">{error.message || "An unexpected error occurred."}</div>
          <button
            className="mt-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-4 py-2 rounded-xl transition-colors shadow-sm cursor-pointer"
            onClick={onRetry}
          >
            Retry Request
          </button>
        </div>
      )}

      {!isLoading && !error && (!resources || resources.length === 0) && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2">
          <div className="text-3xl">🔍</div>
          <div className="text-base font-bold text-[#172B45]">No Response Units Found</div>
          <div className="text-sm text-slate-500 max-w-md">
            No units match the selected filters or no emergency resources are currently registered.
          </div>
        </div>
      )}

      {!isLoading && !error && resources && resources.length > 0 && (
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse" aria-label="Emergency response resources table">
            <thead>
              <tr className="bg-slate-50 border-b border-[#DFE6EF] text-slate-600 text-xs font-bold uppercase tracking-wider">
                <th className="px-6 py-3.5 whitespace-nowrap">Call Sign</th>
                <th className="px-6 py-3.5 whitespace-nowrap">Type</th>
                <th className="px-6 py-3.5 whitespace-nowrap">Home Base Station</th>
                <th className="px-6 py-3.5 whitespace-nowrap">Coordinates</th>
                <th className="px-6 py-3.5 whitespace-nowrap">Status</th>
                <th className="px-6 py-3.5 whitespace-nowrap">Assigned Incident</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {resources.map((r) => {
                const typeLabel = RESOURCE_TYPE_LABELS[r.type] ?? r.type;
                const typeIcon = RESOURCE_TYPE_ICONS[r.type] ?? "🚑";
                const isAvailable = r.status === "AVAILABLE";

                // Resolve authoritative assignment
                const assignment =
                  (r.assigned_incident_code
                    ? {
                        incidentId: r.assigned_incident_id ?? "",
                        incidentCode: r.assigned_incident_code,
                      }
                    : undefined) ??
                  assignments?.[r.id] ??
                  assignments?.[r.call_sign];

                const hasActiveAssignment = r.status === "ASSIGNED" && Boolean(assignment?.incidentCode);

                return (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4">
                      <span className="font-mono font-bold text-blue-600">{r.call_sign}</span>
                    </td>
                    <td className="px-6 py-4 text-[#172B45]">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <span>{typeIcon}</span>
                        {typeLabel}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-600">{r.home_base_name}</td>
                    <td className="px-6 py-4 font-mono text-xs text-slate-500">
                      {r.home_latitude.toFixed(4)}, {r.home_longitude.toFixed(4)}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                          isAvailable
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        <span className="text-[10px]">{isAvailable ? "●" : "◼"}</span>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {hasActiveAssignment && assignment ? (
                        inRouter ? (
                          <Link
                            to={`/authority/incidents?incident=${encodeURIComponent(assignment.incidentCode || assignment.incidentId)}`}
                            className="font-mono font-bold text-blue-600 hover:text-blue-800 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-600 rounded px-1 py-0.5 transition-colors inline-flex items-center gap-1"
                            title={`View incident ${assignment.incidentCode}`}
                            aria-label={`View assigned incident ${assignment.incidentCode}`}
                          >
                            <span>{assignment.incidentCode}</span>
                            <span className="text-xs opacity-60" aria-hidden="true">↗</span>
                          </Link>
                        ) : (
                          <a
                            href={`/authority/incidents?incident=${encodeURIComponent(assignment.incidentCode || assignment.incidentId)}`}
                            className="font-mono font-bold text-blue-600 hover:text-blue-800 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-600 rounded px-1 py-0.5 transition-colors inline-flex items-center gap-1"
                            title={`View incident ${assignment.incidentCode}`}
                            aria-label={`View assigned incident ${assignment.incidentCode}`}
                          >
                            <span>{assignment.incidentCode}</span>
                            <span className="text-xs opacity-60" aria-hidden="true">↗</span>
                          </a>
                        )
                      ) : (
                        <span className="text-slate-400 font-medium" aria-label="No active incident assignment">
                          —
                        </span>
                      )}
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

