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
        return "bg-[#EDF2FD] text-[#1E2F8F] border border-[#BDD0F6]";
      case "Dispatched":
        return "bg-[#FFF8EB] text-[#8F530B] border border-[#F1D4A5]";
      case "Resolved":
        return "bg-[#EEF9F3] text-[#11643D] border border-[#A7DFC5]";
      case "Not Confirmed":
        return "bg-[#F1F4FA] text-[#46526B] border border-[#DCE2EE]";
      default:
        return "bg-[#EDF2FD] text-[#1E2F8F] border border-[#BDD0F6]";
    }
  };

  return (
    <div className="w-full flex flex-col gap-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[#0F1A33]">Your Emergency Reports</h2>
          <p className="text-xs sm:text-sm text-[#46526B] mt-0.5">
            Track response updates for incidents you have reported.
          </p>
        </div>
        <button
          id="report-emergency-btn"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F1A33] hover:bg-[#1E2F8F] text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer min-h-[44px]"
          onClick={onOpenReportForm}
        >
          Report an emergency
        </button>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 px-6 bg-white border border-[#DCE2EE] rounded-2xl gap-3">
          <div className="w-7 h-7 border-2 border-[#DCE2EE] border-t-[#2F49D1] rounded-full animate-spin" />
          <p className="text-sm text-[#46526B] m-0">Loading your emergency reports…</p>
        </div>
      ) : isError ? (
        <div className="bg-white border border-[#F5C2C0] rounded-2xl p-8 text-center flex flex-col items-center gap-3" role="alert">
          <h3 className="text-base font-semibold text-[#B42318] m-0">Unable to load reports</h3>
          <p className="text-sm text-[#46526B] m-0 max-w-md">
            {error?.message ||
              "We encountered an issue fetching your emergency reports. Please check your connection and try again."}
          </p>
          {onRetry && (
            <button
              type="button"
              className="mt-2 px-4 py-2 bg-[#0F1A33] hover:bg-[#1E2F8F] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer min-h-[40px]"
              onClick={onRetry}
            >
              Try Again
            </button>
          )}
        </div>
      ) : reports.length === 0 ? (
        <div className="text-center py-16 px-6 bg-white border border-dashed border-[#C9D1E2] rounded-2xl flex flex-col items-center gap-3">
          <p className="text-lg font-semibold text-[#0F1A33] m-0">No Emergency Reports</p>
          <p className="text-sm text-[#46526B] max-w-md m-0">
            You haven't reported any emergencies yet. In case of an urgent incident or disaster, click below to submit a report.
          </p>
          <button
            className="mt-2 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0F1A33] hover:bg-[#1E2F8F] text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer min-h-[44px]"
            onClick={onOpenReportForm}
          >
            Report an emergency
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {reports.map((report) => (
            <div
              key={report.id}
              className="bg-white border border-[#DCE2EE] rounded-2xl p-5 cursor-pointer hover:border-[#2F49D1] transition-colors flex flex-col gap-3"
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
                  <span className="font-mono font-semibold text-base text-[#0F1A33]">
                    {report.incident_code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tracking-wide ${getStatusClass(report.citizen_status)}`}
                  >
                    {report.citizen_status}
                  </span>
                </div>
                <span
                  className="text-xs text-[#5A657C] font-mono tabular-nums"
                  title={formatExactDateTime(report.created_at, true)}
                >
                  {formatReportTimestamp(report.created_at)}
                </span>
              </div>

              <div className="text-sm text-[#33405C] leading-relaxed line-clamp-3">
                {report.description.length > 150
                  ? `${report.description.slice(0, 150)}...`
                  : report.description}
              </div>

              <div className="flex items-center justify-between text-xs text-[#46526B] pt-2 border-t border-[#E6EAF3]">
                <span>
                  {report.location_text ? report.location_text : `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`}
                </span>
                {report.people_count !== null && (
                  <span className="tabular-nums">{report.people_count} {report.people_count === 1 ? "person" : "people"}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
