import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { apiClient } from "../shared/api/client";
import { BrandMark } from "../shared/components/BrandMark";

interface HealthResponse {
  status: string;
  timestamp: string;
}

function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => apiClient.get<HealthResponse>("/health"),
    retry: 2,
  });
}

export function StatusPage() {
  const { data, isLoading, isError, error } = useHealth();

  return (
    <main
      className="min-h-dvh flex flex-col items-center justify-center bg-[#F6F8FC] text-[#0F1A33] gap-6 p-6"
      style={{ fontFamily: "var(--font-dai-sans)" }}
    >
      <h1 className="text-2xl font-semibold m-0 flex items-center gap-2.5 text-[#0F1A33]">
        <BrandMark />
        <span>DisasterAI</span>
      </h1>

      <div className="bg-white border border-[#DCE2EE] rounded-2xl px-8 py-6 text-center min-w-[320px] shadow-xs">
        <p className="m-0 mb-2 text-xs font-mono uppercase tracking-wider text-[#46526B]">
          Backend Status
        </p>

        {isLoading && (
          <p className="text-base font-semibold text-[#92400E]">Connecting…</p>
        )}

        {isError && (
          <>
            <p className="text-base font-semibold text-[#B42318]">Offline</p>
            <p className="text-xs text-[#46526B] mt-2">
              {error instanceof Error ? error.message : "Backend unreachable"}
            </p>
          </>
        )}

        {data && (
          <>
            <p className="text-base font-semibold text-[#11643D]">
              {data.status.toUpperCase()}
            </p>
            <p className="text-xs font-mono tabular-nums text-[#46526B] mt-2">
              {new Date(data.timestamp).toLocaleString()}
            </p>
          </>
        )}
      </div>

      <Link
        to="/"
        className="text-sm font-medium text-[#2F49D1] hover:text-[#1E2F8F] hover:underline"
      >
        ← Back to overview
      </Link>
    </main>
  );
}
