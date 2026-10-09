import type { ReportResponse } from "../types";
import { formatReportTimestamp, formatExactDateTime } from "../utils/formatTime";

interface ReportListProps {
  reports: ReportResponse[];
  isLoading: boolean;
  isError?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  onSelectReport: (reportId: string) => void;
  onOpenReportForm: () => void;
}

export function ReportList({
  reports,
  isLoading,
  isError = false,
  error = null,
  onRetry,
  onSelectReport,
  onOpenReportForm,
}: ReportListProps) {
  const getStatusClass = (status: string) => {
    switch (status) {
      case "Under Review":
        return "bg-blue-50 text-blue-700 border border-blue-200";
      case "Dispatched":
        return "bg-indigo-50 text-indigo-700 border border-indigo-200";
      case "Resolved":
        return "bg-emerald-50 text-emerald-700 border border-emerald-200";
      case "Not Confirmed":
        return "bg-slate-100 text-slate-700 border border-slate-200";
      default:
        return "bg-blue-50 text-blue-700 border border-blue-200";
    }
  };

  return (
    <div className="w-full flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#172B45]">Your Emergency Reports</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track real-time response updates for incidents you have reported.
          </p>
        </div>
        <button
          id="report-emergency-btn"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer"
          onClick={onOpenReportForm}
        >
          🚨 Report an emergency
        </button>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 px-6 bg-white border border-[#DFE6EF] rounded-2xl gap-3">
          <div className="w-8 h-8 border-3 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500 m-0">Loading your emergency reports…</p>
        </div>
      ) : isError ? (
        <div className="bg-white border border-red-200 rounded-2xl p-8 text-center flex flex-col items-center gap-3 shadow-sm" role="alert">
          <span className="text-3xl" aria-hidden="true">
            ⚠️
          </span>
          <h3 className="text-base font-bold text-red-700 m-0">Unable to load reports</h3>
          <p className="text-sm text-slate-500 m-0 max-w-md">
            {error?.message ||
              "We encountered an issue fetching your emergency reports. Please check your connection and try again."}
          </p>
          {onRetry && (
            <button
              type="button"
              className="mt-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer shadow-sm"
              onClick={onRetry}
            >
              Try Again
            </button>
          )}
        </div>
      ) : reports.length === 0 ? (
        <div className="text-center py-16 px-6 bg-white border border-dashed border-slate-300 rounded-2xl flex flex-col items-center gap-3 shadow-sm">
          <span className="text-4xl" aria-hidden="true">
            📋
          </span>
          <p className="text-lg font-bold text-[#172B45] m-0">No Emergency Reports</p>
          <p className="text-sm text-slate-500 max-w-md m-0">
            You haven't reported any emergencies yet. In case of an urgent incident or disaster, click below to submit a report.
          </p>
          <button
            className="mt-2 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer"
            onClick={onOpenReportForm}
          >
            🚨 Report an emergency
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {reports.map((report) => (
            <div
              key={report.id}
              className="bg-white border border-[#DFE6EF] rounded-2xl p-5 cursor-pointer shadow-sm hover:shadow-md hover:border-slate-300 hover:-translate-y-0.5 transition-all flex flex-col gap-3"
              onClick={() => onSelectReport(report.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  onSelectReport(report.id);
                }
              }}
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-base text-[#172B45]">
                    {report.incident_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${getStatusClass(report.citizen_status)}`}
                  >
                    {report.citizen_status}
                  </span>
                </div>
                <span
                  className="text-xs text-slate-500"
                  title={formatExactDateTime(report.created_at, true)}
                >
                  {formatReportTimestamp(report.created_at)}
                </span>
              </div>

              <div className="text-sm text-slate-700 leading-relaxed line-clamp-3">
                {report.description.length > 150
                  ? `${report.description.slice(0, 150)}...`
                  : report.description}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                <span>
                  📍 {report.location_text ? report.location_text : `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`}
                </span>
                {report.people_count !== null && (
                  <span>👥 {report.people_count} {report.people_count === 1 ? "person" : "people"}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

