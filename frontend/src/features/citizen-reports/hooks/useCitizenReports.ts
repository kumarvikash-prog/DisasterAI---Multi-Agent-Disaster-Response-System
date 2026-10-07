/**
 * TanStack Query hooks for citizen emergency reports.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { citizenReportsApi } from "../api";
import type { ReportCreateRequest, ReportResponse } from "../types";

export const reportQueryKeys = {
  all: ["citizen-reports"] as const,
  mine: () => ["citizen-reports", "mine"] as const,
  detail: (id: string) => ["citizen-reports", "detail", id] as const,
};

export function useMyReports() {
  return useQuery<ReportResponse[], Error>({
    queryKey: reportQueryKeys.mine(),
    queryFn: () => citizenReportsApi.listMyReports(),
    staleTime: 10_000,
  });
}

export function useReportDetail(reportId: string | undefined) {
  return useQuery<ReportResponse, Error>({
    queryKey: reportId ? reportQueryKeys.detail(reportId) : ["citizen-reports", "detail", "empty"],
    queryFn: () => {
      if (!reportId) throw new Error("Report ID required");
      return citizenReportsApi.getReport(reportId);
    },
    enabled: Boolean(reportId),
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return 20_000;
      // Terminal states stop polling
      if (data.status === "RESOLVED" || data.status === "REJECTED") {
        return false;
      }
      return 20_000;
    },
    refetchIntervalInBackground: false, // pauses when browser tab/document is hidden
  });
}

export function useSubmitReport() {
  const queryClient = useQueryClient();

  return useMutation<
    ReportResponse,
    Error,
    { data: ReportCreateRequest; idempotencyKey: string }
  >({
    mutationFn: ({ data, idempotencyKey }) =>
      citizenReportsApi.submitReport(data, idempotencyKey),
    onSuccess: (newReport) => {
      // Invalidate list query
      void queryClient.invalidateQueries({ queryKey: reportQueryKeys.mine() });
      // Pre-seed detail query
      queryClient.setQueryData(reportQueryKeys.detail(newReport.id), newReport);
    },
  });
}
