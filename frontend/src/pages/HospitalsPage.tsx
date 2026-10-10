import { HospitalTable, useHospitals } from "../features/hospitals";

export function HospitalsPage() {
  const {
    data: hospitals,
    isLoading,
    error,
    refetch,
  } = useHospitals();

  return (
    <div className="w-full flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172B45] tracking-tight mb-1">Hospitals</h1>
        <p className="text-sm text-slate-500">
          Keep bed counts current. Dispatch suggestions only use hospitals with at least one free bed.
        </p>
      </div>

      <HospitalTable
        hospitals={hospitals}
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
      />
    </div>
  );
}

