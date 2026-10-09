import { useReportDetail } from "../hooks/useCitizenReports";
import { formatReportTimestamp, formatExactDateTime } from "../utils/formatTime";
import { ExternalLinkIcon, MapIcon } from "../../../shared/components/icons";

interface ReportDetailProps {
  reportId: string;
  onBack: () => void;
}

function formatCitizenResource(type: string, count: number): string {
  switch (type.toUpperCase()) {
    case "AMBULANCE":
      return count === 1 ? "Ambulance" : "Ambulances";
    case "FIRE_TRUCK":
      return count === 1 ? "Fire Rescue Unit" : "Fire Rescue Units";
    case "RESCUE_TEAM":
      return count === 1 ? "Rescue Team" : "Rescue Teams";
    case "MEDICAL_TEAM":
      return count === 1 ? "Medical Team" : "Medical Teams";
    default:
      return type.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function getStatusGuidance(status: string): {
  icon: string;
  message: string;
  submessage?: string;
  className: string;
} {
  switch (status) {
    case "Under Review":
      return {
        icon: "⏳",
        message: "Your report is under review by emergency response authorities.",
        submessage:
          "Coordinators are assessing the situation to dispatch appropriate emergency teams. Please remain in a safe location.",
        className: "bg-amber-50 border border-amber-200 text-amber-900",
      };
    case "Dispatched":
      return {
        icon: "🚒",
        message: "Emergency response units have been dispatched to your location.",
        submessage:
          "Units are en route or on-scene. Follow safety guidance from first responders upon arrival.",
        className: "bg-blue-50 border border-blue-200 text-blue-900",
      };
    case "Resolved":
      return {
        icon: "✅",
        message: "This incident has been marked as resolved.",
        submessage:
          "Response operations for this incident have concluded and the situation has stabilized.",
        className: "bg-emerald-50 border border-emerald-200 text-emerald-900",
      };
    case "Not Confirmed":
      return {
        icon: "ℹ️",
        message: "This report was reviewed and marked as not confirmed.",
        submessage:
          "Authorities reviewed the submission and determined no active emergency response was required.",
        className: "bg-slate-100 border border-slate-200 text-slate-800",
      };
    default:
      return {
        icon: "ℹ️",
        message: "Your emergency report has been received and is being processed.",
        className: "bg-amber-50 border border-amber-200 text-amber-900",
      };
  }
}

export function ReportDetail({ reportId, onBack }: ReportDetailProps) {
  const { data: report, isLoading, error } = useReportDetail(reportId);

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

  if (isLoading) {
    return (
      <div className="w-full flex flex-col gap-6">
        <div className="flex flex-col items-center justify-center py-16 px-6 bg-white border border-[#DFE6EF] rounded-2xl gap-3">
          <div className="w-8 h-8 border-3 border-slate-200 border-t-blue-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500 m-0">Loading report details…</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="w-full flex flex-col gap-6">
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium" role="alert">
          {error?.message || "Report could not be found or you do not have permission to view it."}
        </div>
        <button
          className="self-start px-4 py-2 rounded-xl border border-[#DFE6EF] bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
          onClick={onBack}
        >
          ← Back to your reports
        </button>
      </div>
    );
  }

  const isTerminal = report.status === "RESOLVED" || report.status === "REJECTED";
  const guidance = getStatusGuidance(report.citizen_status);

  return (
    <div className="w-full flex flex-col gap-4">
      <button
        className="self-start px-4 py-2 rounded-xl border border-[#DFE6EF] bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
        onClick={onBack}
      >
        ← Back to all reports
      </button>

      <div className="bg-white border border-[#DFE6EF] rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-5">
        <div className="flex items-start justify-between flex-wrap gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xl font-bold text-[#172B45]">{report.incident_code}</span>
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
            Submitted {formatReportTimestamp(report.created_at)}
          </span>
        </div>

        {/* Friendly plain-English status guidance */}
        <div className={`flex items-start gap-3 p-4 rounded-xl text-sm leading-relaxed ${guidance.className}`} role="status">
          <span className="text-lg shrink-0 leading-tight" aria-hidden="true">
            {guidance.icon}
          </span>
          <div>
            <strong>{guidance.message}</strong>
            {guidance.submessage && (
              <p className="mt-1 text-xs opacity-90">
                {guidance.submessage}
              </p>
            )}
          </div>
        </div>

        {/* Emergency Description rendered strictly as plain text */}
        <div>
          <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Emergency Description</span>
          <div className="bg-slate-50 border border-[#DFE6EF] rounded-xl p-4 text-[#172B45] text-sm leading-relaxed whitespace-pre-wrap break-words" id="report-detail-description">
            {report.description}
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-[#DFE6EF] rounded-xl p-4 sm:p-5">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">People Affected</span>
            <span className="text-sm font-semibold text-[#172B45]" id="report-detail-people-count">
              {report.people_count !== null
                ? `${report.people_count} ${report.people_count === 1 ? "person" : "people"}`
                : "Not specified"}
            </span>
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Coordinates</span>
            <div className="flex items-center flex-wrap gap-2.5">
              <span className="font-mono text-sm text-[#172B45] bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200" id="report-detail-coordinates">
                {report.latitude.toFixed(6)}, {report.longitude.toFixed(6)}
              </span>
              <a
                href={`https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=16/${report.latitude}/${report.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 active:bg-blue-200 border border-blue-200 hover:border-blue-300 text-blue-700 hover:text-blue-800 text-xs font-semibold shadow-xs transition-all group cursor-pointer"
                title="Open coordinates in OpenStreetMap (new window)"
              >
                <MapIcon size={14} className="text-blue-600 group-hover:scale-110 transition-transform" />
                <span>Open in OpenStreetMap</span>
                <ExternalLinkIcon size={12} className="text-blue-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </a>
            </div>
          </div>


          {report.location_text && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Landmark / Address</span>
              <span className="text-sm font-semibold text-[#172B45]" id="report-detail-location-text">
                {report.location_text}
              </span>
            </div>
          )}

          {report.reject_reason && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Authority update</span>
              <span className="text-sm text-red-700 font-medium">Not confirmed: {report.reject_reason}</span>
            </div>
          )}

          {report.resolution_note && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Authority update</span>
              <span className="text-sm text-emerald-800 font-medium" id="report-detail-resolution-note">
                Resolved: {report.resolution_note}
              </span>
            </div>
          )}

          {report.response_resources && Object.keys(report.response_resources).length > 0 && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Response Resources</span>
              <ul className="list-none p-0 mt-1 flex flex-col gap-2" id="report-detail-response-resources">
                {Object.entries(report.response_resources).map(([type, count]) => (
                  <li
                    key={type}
                    className="flex items-center gap-2.5 bg-white border border-[#DFE6EF] rounded-xl px-3 py-2 text-sm text-[#172B45]"
                    aria-label={`${count} ${formatCitizenResource(type, count)}`}
                  >
                    <span className="bg-blue-50 text-blue-700 font-bold text-xs px-2 py-0.5 rounded-full border border-blue-200">
                      {count}
                    </span>
                    <span>{formatCitizenResource(type, count)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {!isTerminal && (
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Checking live updates every 20 seconds</span>
          </div>
        )}
      </div>
    </div>
  );
}

