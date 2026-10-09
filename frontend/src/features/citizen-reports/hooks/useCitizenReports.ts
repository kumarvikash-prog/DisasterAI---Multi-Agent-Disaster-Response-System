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
    staleTime: 5_000,
    refetchInterval: (query) => {
      const reports = query.state.data;
      if (!reports || reports.length === 0) return 30_000;
      const hasActive = reports.some(
        (r) => r.status !== "RESOLVED" && r.status !== "REJECTED"
      );
      return hasActive ? 10_000 : 30_000;
    },
    refetchIntervalInBackground: false,
  });
}

export function useReportDetail(reportId: string | undefined) {
  const queryClient = useQueryClient();

  return useQuery<ReportResponse, Error>({
    queryKey: reportId ? reportQueryKeys.detail(reportId) : ["citizen-reports", "detail", "empty"],
    queryFn: async () => {
      if (!reportId) throw new Error("Report ID required");
      const report = await citizenReportsApi.getReport(reportId);
      queryClient.setQueryData<ReportResponse[]>(reportQueryKeys.mine(), (prevReports) => {
        if (!prevReports) return prevReports;
        return prevReports.map((item) => (item.id === report.id ? report : item));
      });
      return report;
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
    refetchIntervalInBackground: false,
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
