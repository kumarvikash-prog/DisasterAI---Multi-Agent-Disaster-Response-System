import { useState } from "react";
import type { HospitalPublic } from "../types";
import { formatRelativeTime } from "../utils/formatTime";
import { HospitalEditModal } from "./HospitalEditModal";

interface HospitalTableProps {
  hospitals: HospitalPublic[] | undefined;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
}

export function HospitalTable({
  hospitals,
  isLoading,
  error,
  onRetry,
}: HospitalTableProps) {
  const [selectedHospital, setSelectedHospital] = useState<HospitalPublic | null>(null);

  const activeHospital = selectedHospital
    ? hospitals?.find((h) => h.id === selectedHospital.id) ?? selectedHospital
    : null;

  return (
    <section className="w-full flex flex-col gap-4" aria-label="Hospital facilities and bed capacities">
      {/* Meta Bar */}
      <div className="flex items-center justify-between flex-wrap gap-2 px-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#46526B]">
          Regional Medical Facilities
        </span>
        <span className="text-xs font-semibold text-[#46526B] font-mono tabular-nums">
          {hospitals ? `${hospitals.length} hospital${hospitals.length === 1 ? "" : "s"}` : "--"}
        </span>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-[#DCE2EE]">
          <div className="text-base font-semibold text-[#0F1A33]">Loading Hospital Facilities...</div>
          <div className="text-sm text-[#46526B]">Fetching regional medical center bed capacities and status.</div>
        </div>
      )}

      {/* Error State */}
      {error && !isLoading && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-[#DCE2EE]">
          <div className="text-base font-semibold text-[#B42318]">Failed to Load Hospitals</div>
          <div className="text-sm text-[#46526B]">{error.message || "An unexpected error occurred."}</div>
          <button
            type="button"
            className="mt-3 bg-[#0F1A33] hover:bg-[#1E2F8F] text-white font-semibold text-sm px-4 py-2 rounded-xl transition-colors cursor-pointer"
            onClick={onRetry}
          >
            Retry Request
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && (!hospitals || hospitals.length === 0) && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-[#DCE2EE]">
          <div className="text-base font-semibold text-[#0F1A33]">No Hospitals Registered</div>
          <div className="text-sm text-[#46526B] max-w-md">
            No medical centers found in the current jurisdiction.
          </div>
        </div>
      )}

      {/* Responsive Cards Grid */}
      {!isLoading && !error && hospitals && hospitals.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {hospitals.map((h) => {
            const generalRatio = h.total_beds > 0 ? h.available_beds / h.total_beds : 0;
            const clampedGeneralPct = Math.min(100, Math.max(0, Math.round(generalRatio * 100)));
            const icuRatio = h.icu_total > 0 ? h.icu_available / h.icu_total : 0;
            const clampedIcuPct = Math.min(100, Math.max(0, Math.round(icuRatio * 100)));

            const isZeroGeneralBeds = h.available_beds <= 0;
            const isLowGeneralBeds = !isZeroGeneralBeds && generalRatio < 0.1;
            const isZeroICUBeds = h.icu_available <= 0;
            const isLowICUBeds = !isZeroICUBeds && icuRatio < 0.1;

            return (
              <article
                key={h.id}
                className="bg-white border border-[#DCE2EE] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 relative"
                aria-labelledby={`hospital-name-${h.id}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h2
                      id={`hospital-name-${h.id}`}
                      className="text-base sm:text-lg font-semibold text-[#0F1A33] tracking-tight leading-snug break-words flex-1 min-w-0"
                    >
                      {h.name}
                    </h2>
                    <span
                      className="text-xs text-[#5A657C] font-medium font-mono whitespace-nowrap shrink-0 pt-0.5 tabular-nums"
                      title={h.updated_at}
                    >
                      {formatRelativeTime(h.updated_at)}
                    </span>
                  </div>

                  <div className="text-[11px] font-mono text-[#5A657C] tabular-nums">
                    {h.latitude.toFixed(4)}, {h.longitude.toFixed(4)}
                  </div>

                  {isZeroGeneralBeds ? (
                    <div
                      className="mt-2.5 px-3 py-1 bg-[#FDF2F2] border border-[#F5C2C0] text-[#B42318] text-xs font-medium rounded-full inline-flex items-center gap-1.5 self-start"
                      role="status"
                    >
                      <span>No beds free. Excluded from dispatch</span>
                    </div>
                  ) : isZeroICUBeds ? (
                    <div
                      className="mt-2.5 px-3 py-1 bg-[#FFF8EB] border border-[#F1D4A5] text-[#8F530B] text-xs font-medium rounded-full inline-flex items-center gap-1.5 self-start"
                      role="status"
                    >
                      <span>ICU capacity exhausted</span>
                    </div>
                  ) : null}
                </div>

                {/* Capacities Section */}
                <div className="space-y-4">
                  {/* General Bed Availability */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[#33405C]">Available beds</span>
                      <div className="flex items-baseline gap-1 tabular-nums">
                        <span
                          className={`font-mono font-semibold text-xl ${
                            isZeroGeneralBeds
                              ? "text-[#B42318]"
                              : isLowGeneralBeds
                              ? "text-[#8F530B]"
                              : "text-[#11643D]"
                          }`}
                        >
                          {h.available_beds}
                        </span>
                        <span className="text-[#5A657C] text-xs font-medium">of </span>
                        <span className="text-[#46526B] font-medium">{h.total_beds} beds</span>
                      </div>
                    </div>

                    <div
                      className="w-full bg-[#E6EAF3] rounded-full h-2 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={h.available_beds}
                      aria-valuemin={0}
                      aria-valuemax={h.total_beds}
                      aria-label={`General beds: ${h.available_beds} of ${h.total_beds} available`}
                    >
                      <div
                        className={`h-2 rounded-full ${
                          isZeroGeneralBeds
                            ? "bg-[#B42318]"
                            : isLowGeneralBeds
                            ? "bg-[#D97706]"
                            : "bg-[#15803D]"
                        }`}
                        style={{ width: `${clampedGeneralPct}%` }}
                      />
                    </div>
                  </div>

                  {/* ICU Availability */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[#33405C]">ICU beds available</span>
                      <div className="flex items-baseline gap-1 tabular-nums">
                        <span
                          className={`font-mono font-semibold text-base sm:text-lg ${
                            isZeroICUBeds
                              ? "text-[#B42318]"
                              : isLowICUBeds
                              ? "text-[#8F530B]"
                              : "text-[#11643D]"
                          }`}
                        >
                          {h.icu_available}
                        </span>
                        <span className="text-[#5A657C] text-xs font-medium">of </span>
                        <span className="text-[#46526B] font-medium">{h.icu_total} ICU</span>
                      </div>
                    </div>

                    <div
                      className="w-full bg-[#E6EAF3] rounded-full h-2 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={h.icu_available}
                      aria-valuemin={0}
                      aria-valuemax={h.icu_total}
                      aria-label={`ICU beds: ${h.icu_available} of ${h.icu_total} available`}
                    >
                      <div
                        className={`h-2 rounded-full ${
                          isZeroICUBeds
                            ? "bg-[#B42318]"
                            : isLowICUBeds
                            ? "bg-[#D97706]"
                            : "bg-[#15803D]"
                        }`}
                        style={{ width: `${clampedIcuPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    className="px-3.5 py-1.5 rounded-xl border border-[#DCE2EE] bg-white text-xs font-semibold text-[#0F1A33] hover:bg-[#F6F8FC] hover:border-[#2F49D1] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#E8A33D]"
                    onClick={() => setSelectedHospital(h)}
                    id={`edit-hospital-${h.id}`}
                  >
                    Edit Capacity
                  </button>
                  {h.updated_by && (
                    <span
                      className="text-[11px] text-[#5A657C] truncate max-w-[140px]"
                      title={`Updated by: ${h.updated_by}`}
                    >
                      By {h.updated_by}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Capacity Edit Modal */}
      {activeHospital && (
        <HospitalEditModal
          hospital={activeHospital}
          isOpen={Boolean(activeHospital)}
          onClose={() => setSelectedHospital(null)}
          onLatestLoaded={(latest) => setSelectedHospital(latest)}
        />
      )}
    </section>
  );
}
