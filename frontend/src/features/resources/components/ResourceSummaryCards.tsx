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
          <div key={i} className="bg-white border border-[#DCE2EE] rounded-2xl p-5 flex flex-col gap-2">
            <div className="h-4 w-28 bg-[#EDF1F8] rounded" />
            <div className="h-8 w-16 bg-[#EDF1F8] rounded" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE2EE] rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#46526B] uppercase tracking-wider">
            <span>Total Units</span>
            <span className="text-base" aria-hidden="true">🛡️</span>
          </div>
          <div className="text-3xl font-semibold text-[#0F1A33] font-mono tabular-nums">{summary.total_units}</div>
          <div className="flex items-center gap-2 text-xs text-[#46526B]">
            <span>Active emergency fleet</span>
          </div>
        </div>

        <div className="bg-white border border-[#DCE2EE] rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#46526B] uppercase tracking-wider">
            <span>Available Units</span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#15803D]" aria-hidden="true" />
          </div>
          <div className="text-3xl font-semibold text-[#11643D] font-mono tabular-nums">
            {summary.total_available}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#11643D] font-semibold">Ready for dispatch</span>
          </div>
        </div>

        <div className="bg-white border border-[#DCE2EE] rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#46526B] uppercase tracking-wider">
            <span>Assigned Units</span>
            <span className="w-2.5 h-2.5 rounded-sm bg-[#8F530B]" aria-hidden="true" />
          </div>
          <div className="text-3xl font-semibold text-[#8F530B] font-mono tabular-nums">
            {summary.total_assigned}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#8F530B] font-semibold">Currently on mission</span>
          </div>
        </div>
      </div>

      <h2 className="text-base font-semibold text-[#0F1A33] mt-2">Fleet Readiness by Type</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summary.types.map((t) => {
          const label = RESOURCE_TYPE_LABELS[t.type] ?? t.type;
          const icon = RESOURCE_TYPE_ICONS[t.type] ?? "🚑";
          return (
            <div key={t.type} className="bg-white border border-[#DCE2EE] rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-[#0F1A33] flex items-center gap-2">
                  <span>{icon}</span> {label}
                </span>
                <span className="bg-[#EDF2FD] text-[#1E2F8F] border border-[#BDD0F6] px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums">
                  {t.total} total
                </span>
              </div>
              <div className="flex justify-between items-center text-xs pt-2 border-t border-[#E6EAF3] text-[#46526B] tabular-nums">
                <span className="text-[#11643D] font-semibold">Available: {t.available}</span>
                <span className="text-[#8F530B] font-semibold">Assigned: {t.assigned}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
