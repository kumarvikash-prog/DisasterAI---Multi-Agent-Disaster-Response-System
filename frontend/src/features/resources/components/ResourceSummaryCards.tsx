import {
  RESOURCE_TYPE_ICONS,
  RESOURCE_TYPE_LABELS,
  type ResourceSummaryResponse,
} from "../types";

interface ResourceSummaryCardsProps {
  summary: ResourceSummaryResponse | undefined;
  isLoading: boolean;
}

export function ResourceSummaryCards({ summary, isLoading }: ResourceSummaryCardsProps) {
  if (isLoading || !summary) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-[#DFE6EF] rounded-2xl p-5 flex flex-col gap-2 shadow-sm animate-pulse">
            <div className="h-4 w-28 bg-slate-200 rounded"></div>
            <div className="h-8 w-16 bg-slate-200 rounded"></div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Overall fleet totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DFE6EF] rounded-2xl p-5 flex flex-col gap-2 shadow-sm hover:border-blue-500 transition-all">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Total Units</span>
            <span className="text-lg">🛡️</span>
          </div>
          <div className="text-3xl font-extrabold text-[#172B45]">{summary.total_units}</div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Active emergency fleet</span>
          </div>
        </div>

        <div className="bg-white border border-[#DFE6EF] rounded-2xl p-5 flex flex-col gap-2 shadow-sm hover:border-blue-500 transition-all">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Available Units</span>
            <span className="text-lg">🟢</span>
          </div>
          <div className="text-3xl font-extrabold text-emerald-600">
            {summary.total_available}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-emerald-600 font-semibold">Ready for dispatch</span>
          </div>
        </div>

        <div className="bg-white border border-[#DFE6EF] rounded-2xl p-5 flex flex-col gap-2 shadow-sm hover:border-blue-500 transition-all">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Assigned Units</span>
            <span className="text-lg">🟠</span>
          </div>
          <div className="text-3xl font-extrabold text-amber-600">
            {summary.total_assigned}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-amber-600 font-semibold">Currently on mission</span>
          </div>
        </div>
      </div>

      {/* Breakdown per Resource Type */}
      <h2 className="text-base font-bold text-[#172B45] mt-2">Fleet Readiness by Type</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summary.types.map((t) => {
          const label = RESOURCE_TYPE_LABELS[t.type] ?? t.type;
          const icon = RESOURCE_TYPE_ICONS[t.type] ?? "🚑";
          return (
            <div key={t.type} className="bg-white border border-[#DFE6EF] rounded-2xl p-4 flex flex-col gap-3 shadow-sm hover:shadow-md transition-all">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-[#172B45] flex items-center gap-2">
                  <span>{icon}</span> {label}
                </span>
                <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full text-xs font-bold">
                  {t.total} total
                </span>
              </div>
              <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-100 text-slate-600">
                <span className="text-emerald-600 font-semibold">Available: {t.available}</span>
                <span className="text-amber-600 font-semibold">Assigned: {t.assigned}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

