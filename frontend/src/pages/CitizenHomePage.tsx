/**
 * Citizen home page — M1.3 Emergency Reporting & Tracking.
 *
 * Provides:
 * - Citizen dashboard displaying existing reports
 * - Emergency report submission form with GPS and manual coordinate entry
 * - Real-time report detail view with 20-second background-paused status polling
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthContext } from "../features/auth/AuthContext";
import {
  ReportDetail,
  ReportForm,
  ReportList,
  useMyReports,
  type ReportResponse,
} from "../features/citizen-reports";
import styles from "./home.module.css";

type CitizenView = "list" | "create" | "detail";

export function CitizenHomePage() {
  const { user, logout } = useAuthContext();
  const navigate = useNavigate();

  const [view, setView] = useState<CitizenView>("list");
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const {
    data: reports = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useMyReports();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const handleOpenForm = () => {
    setView("create");
  };

  const handleCancelForm = () => {
    setView("list");
  };

  const handleReportCreated = (createdReport: ReportResponse) => {
    setSelectedReportId(createdReport.id);
    setView("detail");
  };

  const handleSelectReport = (reportId: string) => {
    setSelectedReportId(reportId);
    setView("detail");
  };

  const handleBackToList = () => {
    setSelectedReportId(null);
    setView("list");
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brand}>
          <img
            src="/favicon.png"
            alt="DisasterAI logo"
            style={{ width: 22, height: 22, objectFit: "contain" }}
          />
          <span>DisasterAI</span>
        </span>
        <div className={styles.headerRight}>
          <span className={styles.roleBadge}>CITIZEN</span>
          <span className={styles.userName}>{user?.name}</span>
          <button
            id="citizen-logout"
            className={styles.logoutBtn}
            onClick={handleLogout}
          >
            Sign out
          </button>
        </div>
      </header>

      <main
        style={{
          flex: 1,
          width: "100%",
          maxWidth: "860px",
          margin: "0 auto",
          padding: "1.5rem 1rem",
          boxSizing: "border-box",
        }}
      >
        {view === "list" && (
          <ReportList
            reports={reports}
            isLoading={isLoading}
            isError={isError}
            error={error}
            onRetry={() => void refetch()}
            onSelectReport={handleSelectReport}
            onOpenReportForm={handleOpenForm}
          />
        )}

        {view === "create" && (
          <ReportForm
            onSuccess={handleReportCreated}
            onCancel={handleCancelForm}
          />
        )}

        {view === "detail" && selectedReportId && (
          <ReportDetail
            reportId={selectedReportId}
            onBack={handleBackToList}
          />
        )}
      </main>
    </div>
  );
}
