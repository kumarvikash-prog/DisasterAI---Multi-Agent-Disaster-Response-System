import { CitizenStatusBanner } from "../../../shared/components/CitizenStatusBanner";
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
  tone: "neutral" | "amber" | "blue" | "emerald";
  statusKey: string;
} {
  switch (status) {
    case "Under Review":
      return {
        icon: "⏳",
        message: "Your report is under review by emergency response authorities.",
        submessage:
          "Coordinators are assessing the situation to dispatch appropriate emergency teams. Please remain in a safe location.",
        tone: "amber",
        statusKey: "pending",
      };
    case "Dispatched":
      return {
        icon: "🚒",
        message: "Emergency response units have been dispatched to your location.",
        submessage:
          "Units are en route or on-scene. Follow safety guidance from first responders upon arrival.",
        tone: "blue",
        statusKey: "dispatched",
      };
    case "Resolved":
      return {
        icon: "✅",
        message: "This incident has been marked as resolved.",
        submessage:
          "Response operations for this incident have concluded and the situation has stabilized.",
        tone: "emerald",
        statusKey: "resolved",
      };
    case "Not Confirmed":
      return {
        icon: "ℹ️",
        message: "This report was reviewed and marked as not confirmed.",
        submessage:
          "Authorities reviewed the submission and determined no active emergency response was required.",
        tone: "neutral",
        statusKey: "rejected",
      };
    default:
      return {
        icon: "ℹ️",
        message: "Your emergency report has been received and is being processed.",
        tone: "amber",
        statusKey: "pending",
      };
  }
}

export function ReportDetail({ reportId, onBack }: ReportDetailProps) {
  const { data: report, isLoading, error } = useReportDetail(reportId);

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

  if (isLoading) {
    return (
      <div className="w-full flex flex-col gap-6">
        <div className="flex flex-col items-center justify-center py-16 px-6 bg-white border border-[#DCE2EE] rounded-2xl gap-3">
          <div className="w-7 h-7 border-2 border-[#DCE2EE] border-t-[#2F49D1] rounded-full animate-spin" />
          <p className="text-sm text-[#46526B] m-0">Loading report details…</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="w-full flex flex-col gap-6">
        <div className="p-4 rounded-xl bg-[#FDF2F2] border border-[#F5C2C0] text-[#B42318] text-sm font-medium" role="alert">
          {error?.message || "Report could not be found or you do not have permission to view it."}
        </div>
        <button
          className="self-start px-4 py-2 rounded-xl border border-[#DCE2EE] bg-white text-[#0F1A33] text-sm font-semibold hover:bg-[#F6F8FC] transition-colors cursor-pointer min-h-[44px]"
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
        className="self-start px-4 py-2 rounded-xl border border-[#DCE2EE] bg-white text-[#0F1A33] text-sm font-semibold hover:bg-[#F6F8FC] transition-colors cursor-pointer min-h-[44px]"
        onClick={onBack}
      >
        ← Back to all reports
      </button>

      <div className="bg-white border border-[#DCE2EE] rounded-2xl p-6 sm:p-8 flex flex-col gap-5">
        <div className="flex items-start justify-between flex-wrap gap-3 pb-4 border-b border-[#E6EAF3]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xl font-semibold text-[#0F1A33]">{report.incident_code}</span>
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
            Submitted {formatReportTimestamp(report.created_at)}
          </span>
        </div>

        {/* Plain-English citizen status banner without internal scoring or facility IDs */}
        <CitizenStatusBanner
          title={guidance.message}
          note={guidance.submessage}
          icon={guidance.icon}
          tone={guidance.tone}
          statusKey={guidance.statusKey}
          compact
        />

        {/* Emergency Description rendered strictly as plain text */}
        <div>
          <span className="block text-xs font-semibold text-[#46526B] uppercase tracking-wider mb-2">Emergency Description</span>
          <div className="bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-4 text-[#0F1A33] text-sm leading-relaxed whitespace-pre-wrap break-words" id="report-detail-description">
            {report.description}
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F6F8FC] border border-[#DCE2EE] rounded-xl p-4 sm:p-5">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider">People Affected</span>
            <span className="text-sm font-semibold text-[#0F1A33] tabular-nums" id="report-detail-people-count">
              {report.people_count !== null
                ? `${report.people_count} ${report.people_count === 1 ? "person" : "people"}`
                : "Not specified"}
            </span>
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider">Coordinates</span>
            <div className="flex items-center flex-wrap gap-2.5">
              <span className="font-mono text-sm text-[#0F1A33] bg-white px-2.5 py-1 rounded-lg border border-[#DCE2EE] tabular-nums" id="report-detail-coordinates">
                {report.latitude.toFixed(6)}, {report.longitude.toFixed(6)}
              </span>
              <a
                href={`https://www.openstreetmap.org/?mlat=${report.latitude}&mlon=${report.longitude}#map=16/${report.latitude}/${report.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EDF2FD] hover:bg-[#E1EAFC] border border-[#BDD0F6] text-[#1E2F8F] text-xs font-semibold transition-colors cursor-pointer"
                title="Open coordinates in OpenStreetMap (new window)"
              >
                <MapIcon size={14} className="text-[#2F49D1]" />
                <span>Open in OpenStreetMap</span>
                <ExternalLinkIcon size={12} className="text-[#2F49D1]" />
              </a>
            </div>
          </div>

          {report.location_text && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider">Landmark / Address</span>
              <span className="text-sm font-semibold text-[#0F1A33]" id="report-detail-location-text">
                {report.location_text}
              </span>
            </div>
          )}

          {report.reject_reason && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider">Authority update</span>
              <span className="text-sm text-[#B42318] font-medium">Not confirmed: {report.reject_reason}</span>
            </div>
          )}

          {report.resolution_note && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider">Authority update</span>
              <span className="text-sm text-[#11643D] font-medium" id="report-detail-resolution-note">
                Resolved: {report.resolution_note}
              </span>
            </div>
          )}

          {report.response_resources && Object.keys(report.response_resources).length > 0 && (
            <div className="flex flex-col gap-1 col-span-full">
              <span className="text-xs font-semibold text-[#46526B] uppercase tracking-wider">Response Resources</span>
              <ul className="list-none p-0 mt-1 flex flex-col gap-2" id="report-detail-response-resources">
                {Object.entries(report.response_resources).map(([type, count]) => (
                  <li
                    key={type}
                    className="flex items-center gap-2.5 bg-white border border-[#DCE2EE] rounded-xl px-3 py-2 text-sm text-[#0F1A33]"
                    aria-label={`${count} ${formatCitizenResource(type, count)}`}
                  >
                    <span className="bg-[#EDF2FD] text-[#1E2F8F] font-semibold font-mono text-xs px-2 py-0.5 rounded-full border border-[#BDD0F6] tabular-nums">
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
          <div className="flex items-center gap-2 text-xs text-[#46526B] mt-2">
            <span>Checking live updates every 20 seconds</span>
          </div>
        )}
      </div>
    </div>
  );
}
