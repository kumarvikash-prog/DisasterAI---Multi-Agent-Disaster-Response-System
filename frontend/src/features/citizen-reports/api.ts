/**
 * API client functions for citizen emergency reports.
 */

import { apiClient } from "../../shared/api/client";
import type { ReportCreateRequest, ReportResponse } from "./types";

export const citizenReportsApi = {
  submitReport: (
    data: ReportCreateRequest,
    idempotencyKey: string,
  ): Promise<ReportResponse> => {
    return apiClient.post<ReportResponse>("/reports", data, {
      "Idempotency-Key": idempotencyKey,
    });
  },

  listMyReports: (): Promise<ReportResponse[]> => {
    return apiClient.get<ReportResponse[]>("/reports/mine");
  },

  getReport: (id: string): Promise<ReportResponse> => {
    return apiClient.get<ReportResponse>(`/reports/${id}`);
  },
};
