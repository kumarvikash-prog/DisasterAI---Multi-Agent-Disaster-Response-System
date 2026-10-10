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

  // Keep selected hospital synchronized with query data updates
  const activeHospital = selectedHospital
    ? hospitals?.find((h) => h.id === selectedHospital.id) ?? selectedHospital
    : null;

  return (
    <section className="w-full flex flex-col gap-4" aria-label="Hospital facilities and bed capacities">
      {/* Meta Bar */}
      <div className="flex items-center justify-between flex-wrap gap-2 px-1">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Regional Medical Facilities
        </span>
        <span className="text-xs font-semibold text-slate-500">
          {hospitals ? `${hospitals.length} hospital${hospitals.length === 1 ? "" : "s"}` : "--"}
        </span>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-[#DFE6EF] shadow-sm">
          <div className="text-3xl animate-pulse">⏳</div>
          <div className="text-base font-bold text-[#172B45]">Loading Hospital Facilities...</div>
          <div className="text-sm text-slate-500">Fetching regional medical center bed capacities and status.</div>
        </div>
      )}

      {/* Error State */}
      {error && !isLoading && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-[#DFE6EF] shadow-sm">
          <div className="text-3xl">⚠️</div>
          <div className="text-base font-bold text-red-600">Failed to Load Hospitals</div>
          <div className="text-sm text-slate-500">{error.message || "An unexpected error occurred."}</div>
          <button
            type="button"
            className="mt-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm px-4 py-2 rounded-xl transition-colors shadow-sm cursor-pointer"
            onClick={onRetry}
          >
            Retry Request
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && (!hospitals || hospitals.length === 0) && (
        <div className="py-16 px-6 text-center flex flex-col items-center justify-center gap-2 bg-white rounded-2xl border border-[#DFE6EF] shadow-sm">
          <div className="text-3xl">🏥</div>
          <div className="text-base font-bold text-[#172B45]">No Hospitals Registered</div>
          <div className="text-sm text-slate-500 max-w-md">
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

            // Availability threshold: <10% capacity is treated as low (amber); >=10% is healthy (emerald)
            const isZeroGeneralBeds = h.available_beds <= 0;
            const isLowGeneralBeds = !isZeroGeneralBeds && generalRatio < 0.1;
            const isZeroICUBeds = h.icu_available <= 0;
            const isLowICUBeds = !isZeroICUBeds && icuRatio < 0.1;

            return (
              <article
                key={h.id}
                className="bg-white border border-[#DFE6EF] rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-5 relative"
                aria-labelledby={`hospital-name-${h.id}`}
              >
                {/* A. Card Header */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <h2
                      id={`hospital-name-${h.id}`}
                      className="text-base sm:text-lg font-bold text-[#172B45] tracking-tight leading-snug break-words flex-1 min-w-0"
                    >
                      {h.name}
                    </h2>
                    <span
                      className="text-xs text-slate-400 font-medium whitespace-nowrap shrink-0 pt-0.5"
                      title={h.updated_at}
                    >
                      {formatRelativeTime(h.updated_at)}
                    </span>
                  </div>

                  <div className="text-[11px] font-mono text-slate-400">
                    {h.latitude.toFixed(4)}, {h.longitude.toFixed(4)}
                  </div>

                  {/* Status Banners */}
                  {isZeroGeneralBeds ? (
                    <div
                      className="mt-2.5 px-3 py-1 bg-red-50/70 border border-red-200 text-red-600 text-xs font-medium rounded-full inline-flex items-center gap-1.5 self-start"
                      role="status"
                    >
                      <span>No beds free. Excluded from dispatch</span>
                    </div>
                  ) : isZeroICUBeds ? (
                    <div
                      className="mt-2.5 px-3 py-1 bg-amber-50/70 border border-amber-200 text-amber-700 text-xs font-medium rounded-full inline-flex items-center gap-1.5 self-start"
                      role="status"
                    >
                      <span>ICU capacity exhausted</span>
                    </div>
                  ) : null}
                </div>

                {/* Capacities Section */}
                <div className="space-y-4">
                  {/* B. General Bed Availability */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-slate-700">Available beds</span>
                      <div className="flex items-baseline gap-1">
                        <span
                          className={`font-mono font-black text-xl ${
                            isZeroGeneralBeds
                              ? "text-red-600"
                              : isLowGeneralBeds
                              ? "text-amber-600"
                              : "text-emerald-700"
                          }`}
                        >
                          {h.available_beds}
                        </span>
                        <span className="text-slate-400 text-xs font-medium">of </span>
                        <span className="text-slate-500 font-medium">{h.total_beds} beds</span>
                      </div>
                    </div>

                    <div
                      className="w-full bg-slate-200/70 rounded-full h-2 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={h.available_beds}
                      aria-valuemin={0}
                      aria-valuemax={h.total_beds}
                      aria-label={`General beds: ${h.available_beds} of ${h.total_beds} available`}
                    >
                      <div
                        className={`h-2 rounded-full transition-all duration-300 ${
                          isZeroGeneralBeds
                            ? "bg-red-500"
                            : isLowGeneralBeds
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                        }`}
                        style={{ width: `${clampedGeneralPct}%` }}
                      />
                    </div>
                  </div>

                  {/* C. ICU Availability */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-slate-700">ICU beds available</span>
                      <div className="flex items-baseline gap-1">
                        <span
                          className={`font-mono font-black text-base sm:text-lg ${
                            isZeroICUBeds
                              ? "text-red-600"
                              : isLowICUBeds
                              ? "text-amber-600"
                              : "text-emerald-700"
                          }`}
                        >
                          {h.icu_available}
                        </span>
                        <span className="text-slate-400 text-xs font-medium">of </span>
                        <span className="text-slate-500 font-medium">{h.icu_total} ICU</span>
                      </div>
                    </div>

                    <div
                      className="w-full bg-slate-200/70 rounded-full h-2 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={h.icu_available}
                      aria-valuemin={0}
                      aria-valuemax={h.icu_total}
                      aria-label={`ICU beds: ${h.icu_available} of ${h.icu_total} available`}
                    >
                      <div
                        className={`h-2 rounded-full transition-all duration-300 ${
                          isZeroICUBeds
                            ? "bg-red-500"
                            : isLowICUBeds
                            ? "bg-amber-500"
                            : "bg-emerald-600"
                        }`}
                        style={{ width: `${clampedIcuPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* E. Actions Footer */}
                <div className="pt-2 flex items-center justify-between">
                  <button
                    type="button"
                    className="px-3.5 py-1.5 rounded-xl border border-[#DFE6EF] bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors shadow-sm cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
                    onClick={() => setSelectedHospital(h)}
                    id={`edit-hospital-${h.id}`}
                  >
                    Edit Capacity
                  </button>
                  {h.updated_by && (
                    <span
                      className="text-[11px] text-slate-400 truncate max-w-[140px]"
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
        />
      )}
    </section>
  );
}

export const HospitalCards = HospitalTable;
