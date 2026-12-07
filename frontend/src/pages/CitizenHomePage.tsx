/**
 * Citizen Home Page — Full-Viewport Responsive Redesign.
 *
 * Implements:
 * - Desktop Full-Width Citizen Portal (Screen 1 Overview, Screen 2 Emergency Report)
 * - Mobile Citizen Experience (Screen 4, 390px frame target)
 * - Persistent navigation sidebar on desktop, bottom navigation on mobile
 * - Quick category shortcuts (Accident, Fire, Flood, Medical, Collapse, Other)
 * - Interactive Location and Zone detection card
 * - Real-time recent report activity tracking and process overview
 * - Preserves all M1.3 reporting, idempotency, validation, and polling contracts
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
import { formatReportTimestamp } from "../features/citizen-reports/utils/formatTime";
import { BrandMark } from "../shared/components/BrandMark";
import {
  ShieldPlusIcon,
  LayoutDashboardIcon,
  ClipboardListIcon,
  CirclePlusIcon,
  MapPinIcon,
  LocateFixedIcon,
  FlameIcon,
  WavesIcon,
  CarIcon,
  HeartPulseIcon,
  Building2Icon,
  EllipsisIcon,
  UserIcon,
  HelpCircleIcon,
  BellIcon,
  ChevronRightIcon,
  CheckIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
} from "../shared/components/icons";

type CitizenView = "overview" | "list" | "create" | "detail" | "nearby" | "profile" | "help";

export function CitizenHomePage() {
  const { user, logout } = useAuthContext();
  const navigate = useNavigate();

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("disasterai_citizen_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("disasterai_citizen_sidebar_collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const [view, setView] = useState<CitizenView>("overview");
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("");

  // Location state on overview card
  const [locationStatus, setLocationStatus] = useState<"idle" | "locating" | "confirmed" | "error">("idle");
  const [detectedLocation, setDetectedLocation] = useState<string | null>(null);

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

  const handleOpenFormWithCategory = (category?: string) => {
    setSelectedCategory(category || "");
    setView("create");
  };

  const handleCancelForm = () => {
    setView("overview");
  };

  const handleReportCreated = (createdReport: ReportResponse) => {
    setSelectedReportId(createdReport.id);
    setView("detail");
  };

  const handleSelectReport = (reportId: string) => {
    setSelectedReportId(reportId);
    setView("detail");
  };

  const handleBackToOverview = () => {
    setSelectedReportId(null);
    setView("overview");
    void refetch();
  };

  const handleGoToOverview = () => {
    setSelectedReportId(null);
    setView("overview");
    void refetch();
  };

  const handleGoToList = () => {
    setSelectedReportId(null);
    setView("list");
    void refetch();
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus("error");
      return;
    }
    setLocationStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationStatus("confirmed");
        setDetectedLocation(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
      },
      () => {
        setLocationStatus("error");
      },
      { timeout: 8000 }
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Under Review":
        return {
          bg: "bg-[#EDF2FD] text-[#1E2F8F] border-[#BDD0F6]",
          dot: "bg-[#2F49D1]",
        };
      case "Dispatched":
        return {
          bg: "bg-[#FFF8EB] text-[#8F530B] border-[#F1D4A5]",
          dot: "bg-[#D97706]",
        };
      case "Resolved":
        return {
          bg: "bg-[#EEF9F3] text-[#11643D] border-[#A7DFC5]",
          dot: "bg-[#15803D]",
        };
      case "Not Confirmed":
        return {
          bg: "bg-[#F1F4FA] text-[#46526B] border-[#DCE2EE]",
          dot: "bg-[#64748B]",
        };
      default:
        return {
          bg: "bg-[#EDF2FD] text-[#1E2F8F] border-[#BDD0F6]",
          dot: "bg-[#2F49D1]",
        };
    }
  };

  const getCategoryIcon = (desc: string) => {
    const lower = desc.toLowerCase();
    if (lower.includes("fire") || lower.includes("smoke")) return FlameIcon;
    if (lower.includes("flood") || lower.includes("water")) return WavesIcon;
    if (lower.includes("accident") || lower.includes("crash") || lower.includes("traffic")) return CarIcon;
    if (lower.includes("collapse") || lower.includes("building")) return Building2Icon;
    if (lower.includes("medical") || lower.includes("injur") || lower.includes("heart")) return HeartPulseIcon;
    return CirclePlusIcon;
  };

  return (
    <div className="min-h-dvh w-full flex bg-[#F6F8FC] text-[#0F1A33] font-sans">
      <aside
        className={`border-r border-[#DCE2EE] bg-white hidden md:flex flex-col justify-between shrink-0 min-h-dvh transition-all duration-200 ease-in-out ${
          isSidebarCollapsed
            ? "w-0 p-0 border-r-0 overflow-hidden opacity-0 pointer-events-none"
            : "w-64 p-5 opacity-100"
        }`}
        aria-hidden={isSidebarCollapsed}
      >
        <div className="space-y-6 min-w-[216px]">
          {/* Brand Logo & Collapse Toggle */}
          <div className="flex items-center justify-between px-2 py-1">
            <button
              type="button"
              onClick={handleGoToOverview}
              className="flex items-center gap-2.5 min-w-0 group cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A33D] rounded-xl"
              title="Go to Dashboard"
            >
              <BrandMark />
              <div className="min-w-0">
                <span className="font-semibold text-base tracking-tight block text-[#0F1A33] group-hover:text-[#1E2F8F] transition-colors truncate">
                  DisasterAI
                </span>
                <span className="text-xs text-[#46526B] font-medium block -mt-0.5 truncate">
                  Citizen Portal
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-1.5 rounded-lg text-[#46526B] hover:text-[#0F1A33] hover:bg-[#F6F8FC] transition-colors cursor-pointer shrink-0 ml-1"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftCloseIcon size={18} />
            </button>
          </div>

          {/* Navigation Items */}
          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold text-[#5A657C] uppercase tracking-wider">
              YOUR PORTAL
            </div>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={handleGoToOverview}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  view === "overview"
                    ? "bg-[#EDF2FD] text-[#1E2F8F]"
                    : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                }`}
              >
                <LayoutDashboardIcon size={18} className={view === "overview" ? "text-[#2F49D1]" : "text-[#5A657C]"} />
                <span>Overview</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenFormWithCategory()}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  view === "create"
                    ? "bg-[#EDF2FD] text-[#1E2F8F]"
                    : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                }`}
              >
                <CirclePlusIcon size={18} className={view === "create" ? "text-[#2F49D1]" : "text-[#5A657C]"} />
                <span>Report Emergency</span>
              </button>

              <button
                type="button"
                onClick={handleGoToList}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  view === "list" || view === "detail"
                    ? "bg-[#EDF2FD] text-[#1E2F8F]"
                    : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                }`}
              >
                <ClipboardListIcon size={18} className={view === "list" || view === "detail" ? "text-[#2F49D1]" : "text-[#5A657C]"} />
                <span>My Reports</span>
              </button>

              <button
                type="button"
                onClick={() => setView("nearby")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  view === "nearby"
                    ? "bg-[#EDF2FD] text-[#1E2F8F]"
                    : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                }`}
              >
                <MapPinIcon size={18} className={view === "nearby" ? "text-[#2F49D1]" : "text-[#5A657C]"} />
                <span>Nearby Help</span>
              </button>

              <button
                type="button"
                onClick={() => setView("profile")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  view === "profile"
                    ? "bg-[#EDF2FD] text-[#1E2F8F]"
                    : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                }`}
              >
                <UserIcon size={18} className={view === "profile" ? "text-[#2F49D1]" : "text-[#5A657C]"} />
                <span>Profile</span>
              </button>

              <button
                type="button"
                onClick={() => setView("help")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  view === "help"
                    ? "bg-[#EDF2FD] text-[#1E2F8F]"
                    : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                }`}
              >
                <HelpCircleIcon size={18} className={view === "help" ? "text-[#2F49D1]" : "text-[#5A657C]"} />
                <span>Help</span>
              </button>
            </nav>
          </div>
        </div>

        {/* Bottom Profile Card */}
        <div className="bg-[#F6F8FC] rounded-2xl p-3 border border-[#DCE2EE] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#EDF2FD] text-[#1E2F8F] flex items-center justify-center font-semibold text-xs shrink-0">
              {user?.name ? user.name[0].toUpperCase() : "C"}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#0F1A33] truncate">{user?.name || "Citizen"}</div>
              <div className="text-[11px] text-[#11643D] font-medium">Verified account</div>
            </div>
          </div>
          <button
            type="button"
            id="citizen-logout"
            onClick={handleLogout}
            className="text-xs font-semibold text-[#46526B] hover:text-[#B42318] px-2 py-1 rounded transition-colors cursor-pointer"
            title="Sign out"
          >
            Exit
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        {/* Mobile Top Header */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-[#DCE2EE] sticky top-0 z-20">
          <button
            type="button"
            onClick={handleGoToOverview}
            className="flex items-center gap-2.5 cursor-pointer text-left"
            title="Go to Overview"
          >
            <BrandMark dark={false} />
            <span className="font-semibold text-base text-[#0F1A33]">DisasterAI</span>
          </button>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setView("help")}
              className="text-xs font-medium text-[#46526B] hover:text-[#2F49D1]"
            >
              Help
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-medium text-[#46526B] hover:text-[#B42318]"
            >
              Sign out
            </button>
          </div>
        </header>

        {/* Desktop Breadcrumbs Bar */}
        <div className="hidden md:flex items-center justify-between px-6 py-3 bg-white border-b border-[#DCE2EE] sticky top-0 z-10">
          <div className="text-xs text-[#46526B] flex items-center gap-3 font-medium min-w-0">
            <button
              type="button"
              onClick={toggleSidebar}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#46526B] hover:text-[#0F1A33] hover:bg-[#F6F8FC] border border-[#DCE2EE] transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              id="citizen-sidebar-toggle"
            >
              {isSidebarCollapsed ? <PanelLeftOpenIcon size={18} /> : <PanelLeftCloseIcon size={18} />}
            </button>
            <div className="flex items-center gap-2 truncate">
              <span>Citizen Portal</span>
              <span>&gt;</span>
              <span className="text-[#0F1A33] font-semibold capitalize">
                {view === "create" ? "Report Emergency" : view === "detail" ? "Report Details" : view}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="bg-[#EEF9F3] text-[#11643D] border border-[#A7DFC5] text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
              <span>Verified account</span>
            </div>
            <button
              type="button"
              className="w-8 h-8 rounded-full border border-[#DCE2EE] flex items-center justify-center text-[#46526B] hover:text-[#0F1A33]"
              title="Notifications"
            >
              <BellIcon size={16} />
            </button>
          </div>
        </div>

        {/* Workspace Content */}
        <main className="flex-1 w-full min-w-0 p-4 md:p-8 pb-24 md:pb-8">
          {/* VIEW: OVERVIEW */}
          {view === "overview" && (
            <div className="space-y-6 max-w-[1200px] mx-auto">
              {/* Mobile Status Tag */}
              <div className="md:hidden flex items-center gap-2">
                <span className="text-[11px] font-semibold text-[#5A657C] uppercase tracking-wider">CITIZEN PORTAL</span>
                <span className="text-[11px] font-semibold text-[#11643D] bg-[#EEF9F3] border border-[#A7DFC5] px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
                  Verified
                </span>
              </div>

              <div
                role="note"
                className="rounded-xl border border-[#F5C2C0] bg-[#FDF2F2] px-4 py-3 text-xs sm:text-sm text-[#0F1A33]"
              >
                <span className="font-semibold text-[#B42318]">In an emergency in India, call 112.</span>{" "}
                <span className="text-[#46526B]">
                  DisasterAI coordinates with authorities and is not a substitute for calling emergency services.
                </span>
              </div>

              {/* Page Title Block */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl md:text-3xl font-semibold text-[#0F1A33] tracking-tight">
                    How can we help?
                  </h1>
                  <p className="text-sm md:text-base text-[#46526B] mt-1">
                    Report an emergency or track the help you've requested.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGoToList}
                  className="hidden md:inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#DCE2EE] rounded-xl text-sm font-semibold text-[#0F1A33] hover:bg-[#F6F8FC] transition-colors self-start md:self-auto cursor-pointer min-h-[44px]"
                >
                  <ClipboardListIcon size={16} className="text-[#2F49D1]" />
                  <span>Track my reports</span>
                </button>
              </div>

              {/* Two Column Grid: Emergency Action & Location */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left Card: Report an Emergency */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DCE2EE] p-5 md:p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-[#1E2F8F] font-semibold text-base md:text-lg mb-1.5">
                      <CirclePlusIcon size={22} className="text-[#2F49D1]" />
                      <span>Report an emergency</span>
                    </div>
                    <p className="text-xs md:text-sm text-[#46526B] mb-4">
                      Share location, type and details with the response authority for assessment.
                    </p>

                    <button
                      type="button"
                      id="report-emergency-btn"
                      onClick={() => handleOpenFormWithCategory()}
                      className="w-full py-3 px-4 bg-[#0F1A33] hover:bg-[#1E2F8F] text-white font-semibold rounded-xl text-sm md:text-base transition-colors flex items-center justify-center gap-2 mb-5 cursor-pointer min-h-[46px]"
                    >
                      <CirclePlusIcon size={18} />
                      <span>Report an emergency</span>
                    </button>

                    <div className="text-xs font-semibold text-[#5A657C] uppercase tracking-wider mb-2.5">
                      Or choose an emergency type
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("accident")}
                        className="flex items-center justify-between p-3 rounded-xl border border-[#DCE2EE] hover:border-[#2F49D1] hover:bg-[#EDF2FD]/50 text-[#0F1A33] transition-colors text-xs md:text-sm font-semibold group cursor-pointer min-h-[44px]"
                      >
                        <div className="flex items-center gap-2">
                          <CarIcon size={16} className="text-[#2F49D1]" />
                          <span>Accident</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-[#5A657C] group-hover:text-[#2F49D1]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("fire")}
                        className="flex items-center justify-between p-3 rounded-xl border border-[#DCE2EE] hover:border-[#2F49D1] hover:bg-[#EDF2FD]/50 text-[#0F1A33] transition-colors text-xs md:text-sm font-semibold group cursor-pointer min-h-[44px]"
                      >
                        <div className="flex items-center gap-2">
                          <FlameIcon size={16} className="text-[#B42318]" />
                          <span>Fire</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-[#5A657C] group-hover:text-[#2F49D1]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("flood")}
                        className="flex items-center justify-between p-3 rounded-xl border border-[#DCE2EE] hover:border-[#2F49D1] hover:bg-[#EDF2FD]/50 text-[#0F1A33] transition-colors text-xs md:text-sm font-semibold group cursor-pointer min-h-[44px]"
                      >
                        <div className="flex items-center gap-2">
                          <WavesIcon size={16} className="text-[#2F49D1]" />
                          <span>Flood</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-[#5A657C] group-hover:text-[#2F49D1]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("medical")}
                        className="flex items-center justify-between p-3 rounded-xl border border-[#DCE2EE] hover:border-[#2F49D1] hover:bg-[#EDF2FD]/50 text-[#0F1A33] transition-colors text-xs md:text-sm font-semibold group cursor-pointer min-h-[44px]"
                      >
                        <div className="flex items-center gap-2">
                          <HeartPulseIcon size={16} className="text-[#B42318]" />
                          <span>Medical</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-[#5A657C] group-hover:text-[#2F49D1]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("collapse")}
                        className="flex items-center justify-between p-3 rounded-xl border border-[#DCE2EE] hover:border-[#2F49D1] hover:bg-[#EDF2FD]/50 text-[#0F1A33] transition-colors text-xs md:text-sm font-semibold group cursor-pointer min-h-[44px]"
                      >
                        <div className="flex items-center gap-2">
                          <Building2Icon size={16} className="text-[#1E2F8F]" />
                          <span>Collapse</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-[#5A657C] group-hover:text-[#2F49D1]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("other")}
                        className="flex items-center justify-between p-3 rounded-xl border border-[#DCE2EE] hover:border-[#2F49D1] hover:bg-[#EDF2FD]/50 text-[#0F1A33] transition-colors text-xs md:text-sm font-semibold group cursor-pointer min-h-[44px]"
                      >
                        <div className="flex items-center gap-2">
                          <EllipsisIcon size={16} className="text-[#46526B]" />
                          <span>Other</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-[#5A657C] group-hover:text-[#2F49D1]" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Card: Current Location & Zone */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DCE2EE] p-5 md:p-6 flex flex-col justify-between">
                  <div>
                    <div className="h-28 md:h-32 rounded-xl bg-[#EDF3FC] border border-[#DCE2EE] relative overflow-hidden mb-4 p-3 flex flex-col justify-between">
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-semibold bg-white/95 px-2 py-0.5 rounded text-[#33405C] border border-[#DCE2EE]">
                          GPS verification
                        </span>
                        <span className="text-[10px] font-semibold bg-white/95 px-2 py-0.5 rounded text-[#33405C] border border-[#DCE2EE]">
                          Browser permission
                        </span>
                      </div>
                      <div className="flex justify-between items-end">
                        <span className="text-[10px] font-semibold bg-white/95 px-2 py-0.5 rounded text-[#33405C] border border-[#DCE2EE]">
                          Coordinates optional until submit
                        </span>
                        <span className="text-[10px] text-[#46526B] font-medium">
                          Location preview
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2 font-semibold text-base text-[#0F1A33]">
                        <MapPinIcon size={18} className="text-[#2F49D1]" />
                        <span>Current location</span>
                      </div>
                      <span className="text-xs text-[#46526B] font-medium">
                        {locationStatus === "confirmed" ? (
                          <span className="text-[#11643D] font-semibold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
                            Confirmed
                          </span>
                        ) : locationStatus === "locating" ? (
                          "Acquiring GPS..."
                        ) : (
                          "Not confirmed"
                        )}
                      </span>
                    </div>

                    <p className="text-xs md:text-sm text-[#46526B] mb-4">
                      {detectedLocation
                        ? `Coordinates detected: ${detectedLocation}`
                        : "Share only with your permission. Confirm your location or enter it manually in the report."}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    className="w-full py-2.5 px-4 bg-white border border-[#DCE2EE] hover:border-[#2F49D1] hover:bg-[#EDF2FD]/40 text-[#0F1A33] font-semibold rounded-xl text-xs md:text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                  >
                    <LocateFixedIcon size={16} className="text-[#2F49D1]" />
                    <span>
                      {locationStatus === "locating"
                        ? "Acquiring location..."
                        : locationStatus === "confirmed"
                        ? "Location acquired ✓"
                        : "Use current location"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Recent Reports Section */}
              <div className="bg-white rounded-2xl border border-[#DCE2EE] p-5 md:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-[#0F1A33]">Recent reports</h2>
                  <button
                    type="button"
                    onClick={handleGoToList}
                    className="text-xs md:text-sm font-semibold text-[#2F49D1] hover:text-[#1E2F8F] flex items-center gap-1 cursor-pointer"
                  >
                    <span>View all</span>
                    <ChevronRightIcon size={14} />
                  </button>
                </div>

                {isLoading ? (
                  <div className="py-8 text-center text-sm text-[#46526B]">
                    Loading recent reports…
                  </div>
                ) : isError ? (
                  <div className="p-4 bg-[#FDF2F2] text-[#B42318] rounded-xl text-xs border border-[#F5C2C0]">
                    {error?.message || "Unable to load reports. Please check your connection."}
                  </div>
                ) : reports.length === 0 ? (
                  <div className="py-8 text-center bg-[#F6F8FC] rounded-xl border border-dashed border-[#DCE2EE]">
                    <p className="text-sm font-medium text-[#33405C]">No emergency reports submitted yet.</p>
                    <p className="text-xs text-[#5A657C] mt-1">When you submit an emergency report, tracking updates will appear here.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E6EAF3]">
                    {reports.slice(0, 3).map((rep) => {
                      const Icon = getCategoryIcon(rep.description);
                      const badge = getStatusBadge(rep.citizen_status);
                      return (
                        <div
                          key={rep.id}
                          onClick={() => handleSelectReport(rep.id)}
                          className="py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#F6F8FC] px-2 rounded-xl transition-colors group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#F1F4FA] text-[#46526B] flex items-center justify-center shrink-0">
                              <Icon size={18} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-[#0F1A33] truncate">
                                {rep.description.length > 50 ? `${rep.description.slice(0, 50)}...` : rep.description}
                              </div>
                              <div className="text-xs text-[#5A657C] flex items-center gap-2">
                                <span className="font-mono">{rep.incident_code}</span>
                                <span>·</span>
                                <span>{rep.location_text || `${rep.latitude.toFixed(2)}, ${rep.longitude.toFixed(2)}`}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${badge.bg}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                              <span>{rep.citizen_status}</span>
                            </span>
                            <span className="text-xs text-[#5A657C] hidden sm:inline font-mono tabular-nums">
                              {formatReportTimestamp(rep.created_at)}
                            </span>
                            <ChevronRightIcon size={16} className="text-[#5A657C] group-hover:text-[#2F49D1]" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-2 flex items-center gap-2 text-xs text-[#33405C] bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE2EE]">
                  <BellIcon size={16} className="text-[#2F49D1] shrink-0" />
                  <span>You'll be notified when a report is reviewed or its status changes.</span>
                </div>
              </div>

              {/* What Happens After You Report? Section */}
              <div className="bg-white rounded-2xl border border-[#DCE2EE] p-5 md:p-6">
                <h2 className="text-lg font-semibold text-[#0F1A33] mb-5">What happens after you report?</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#EDF2FD] text-[#1E2F8F] border border-[#BDD0F6] flex items-center justify-center font-semibold text-xs shrink-0">
                      1
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F1A33]">You report</div>
                      <div className="text-xs text-[#46526B] mt-0.5">Share the location, type and useful details.</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#EDF2FD] text-[#1E2F8F] border border-[#BDD0F6] flex items-center justify-center font-semibold text-xs shrink-0">
                      2
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F1A33]">Response team reviews</div>
                      <div className="text-xs text-[#46526B] mt-0.5">The authority assesses the report and its priority.</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#EDF2FD] text-[#1E2F8F] border border-[#BDD0F6] flex items-center justify-center font-semibold text-xs shrink-0">
                      3
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F1A33]">Help is coordinated</div>
                      <div className="text-xs text-[#46526B] mt-0.5">Suitable resources and nearby facilities are considered.</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#EDF2FD] text-[#1E2F8F] border border-[#BDD0F6] flex items-center justify-center font-semibold text-xs shrink-0">
                      4
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F1A33]">You receive updates</div>
                      <div className="text-xs text-[#46526B] mt-0.5">Track your report through to resolution.</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: CREATE */}
          {view === "create" && (
            <div className="space-y-4 max-w-[1200px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-[#2F49D1] hover:text-[#1E2F8F] flex items-center gap-1.5 mb-2 cursor-pointer"
              >
                <span>&larr; Back to overview</span>
              </button>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8">
                  <ReportForm
                    onSuccess={handleReportCreated}
                    onCancel={handleCancelForm}
                    initialCategory={selectedCategory}
                  />
                </div>

                <div className="lg:col-span-4 space-y-4">
                  <div className="bg-[#EDF2FD] border border-[#BDD0F6] rounded-2xl p-5">
                    <div className="flex items-center gap-2 text-[#1E2F8F] font-semibold text-sm mb-1.5">
                      <ShieldPlusIcon size={18} className="text-[#2F49D1]" />
                      <span>Your safety comes first</span>
                    </div>
                    <p className="text-xs text-[#33405C] leading-relaxed">
                      Report only when it's safe. Don't approach hazards to take a photo or video. Follow the directions of on-scene emergency workers.
                    </p>
                  </div>

                  <div className="bg-white border border-[#DCE2EE] rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-[#0F1A33]">Before you submit</h3>
                    <ul className="space-y-2 text-xs text-[#46526B]">
                      <li className="flex items-center gap-2">
                        <CheckIcon size={14} className="text-[#15803D]" />
                        <span>Choose the emergency type.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckIcon size={14} className="text-[#15803D]" />
                        <span>Confirm the emergency location.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckIcon size={14} className="text-[#15803D]" />
                        <span>Describe what is happening.</span>
                      </li>
                    </ul>
                  </div>

                  <div className="bg-white border border-[#DCE2EE] rounded-2xl p-5 space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#0F1A33]">What happens next?</h3>
                    <p className="text-xs text-[#46526B] leading-relaxed">
                      The response team reviews your report and its priority. Resources are coordinated after assessment.
                    </p>
                    <p className="text-xs text-[#46526B] leading-relaxed">
                      Track review and status updates in My Reports.
                    </p>
                    <div className="pt-2">
                      <span className="text-[11px] font-semibold text-[#1E2F8F] bg-[#EDF2FD] px-2.5 py-1 rounded-full border border-[#BDD0F6]">
                        • Authority assessment
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: LIST */}
          {view === "list" && (
            <div className="space-y-4 max-w-[1200px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-[#2F49D1] hover:text-[#1E2F8F] flex items-center gap-1.5 cursor-pointer"
              >
                <span>&larr; Back to overview</span>
              </button>

              <ReportList
                reports={reports}
                isLoading={isLoading}
                isError={isError}
                error={error}
                onRetry={() => void refetch()}
                onSelectReport={handleSelectReport}
                onOpenReportForm={() => handleOpenFormWithCategory()}
              />
            </div>
          )}

          {/* VIEW: DETAIL */}
          {view === "detail" && selectedReportId && (
            <div className="space-y-4 max-w-[1200px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-[#2F49D1] hover:text-[#1E2F8F] flex items-center gap-1.5 cursor-pointer"
              >
                <span>&larr; Back to overview</span>
              </button>

              <ReportDetail
                reportId={selectedReportId}
                onBack={handleBackToOverview}
              />
            </div>
          )}

          {/* VIEW: NEARBY HELP */}
          {view === "nearby" && (
            <div className="space-y-4 max-w-[1200px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-[#2F49D1] hover:text-[#1E2F8F] flex items-center gap-1.5 cursor-pointer"
              >
                <span>&larr; Back to overview</span>
              </button>
              <div className="bg-white rounded-2xl border border-[#DCE2EE] p-6 space-y-4">
                <div className="flex items-center gap-2 text-lg font-semibold text-[#0F1A33]">
                  <MapPinIcon size={20} className="text-[#2F49D1]" />
                  <span>Emergency Guidance & Contacts</span>
                </div>
                <p className="text-sm text-[#46526B]">
                  During emergency situations, call India emergency helpline 112 first for immediate response, or submit a report so authorities can coordinate dispatch.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 rounded-xl border border-[#DCE2EE] bg-[#F6F8FC]">
                    <div className="font-semibold text-sm text-[#0F1A33]">National Emergency Number</div>
                    <div className="text-xs text-[#46526B] mt-1">Dial 112 for police, fire, or ambulance</div>
                  </div>
                  <div className="p-4 rounded-xl border border-[#DCE2EE] bg-[#F6F8FC]">
                    <div className="font-semibold text-sm text-[#0F1A33]">Submit Geo-Located Report</div>
                    <div className="text-xs text-[#46526B] mt-1">Share browser GPS coordinates with authorities</div>
                  </div>
                  <div className="p-4 rounded-xl border border-[#DCE2EE] bg-[#F6F8FC]">
                    <div className="font-semibold text-sm text-[#0F1A33]">Track Status Updates</div>
                    <div className="text-xs text-[#46526B] mt-1">Watch dispatch confirmation under My Reports</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: PROFILE */}
          {view === "profile" && (
            <div className="space-y-4 max-w-[1200px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-[#2F49D1] hover:text-[#1E2F8F] flex items-center gap-1.5 cursor-pointer"
              >
                <span>&larr; Back to overview</span>
              </button>
              <div className="bg-white rounded-2xl border border-[#DCE2EE] p-6 max-w-xl space-y-4">
                <h2 className="text-lg font-semibold text-[#0F1A33]">Citizen Account Profile</h2>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-[#5A657C] text-xs block">Full Name</span>
                    <span className="font-semibold text-[#0F1A33]">{user?.name || "Citizen"}</span>
                  </div>
                  <div>
                    <span className="text-[#5A657C] text-xs block">Email Address</span>
                    <span className="font-semibold text-[#0F1A33]">{user?.email || "—"}</span>
                  </div>
                  <div>
                    <span className="text-[#5A657C] text-xs block">Role</span>
                    <span className="font-semibold text-[#1E2F8F] bg-[#EDF2FD] px-2 py-0.5 rounded text-xs">
                      {user?.role || "CITIZEN"}
                    </span>
                  </div>
                </div>
                <div className="pt-4 border-t border-[#E6EAF3] flex justify-end">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-4 py-2 bg-[#FDF2F2] text-[#B42318] border border-[#F5C2C0] hover:bg-[#FCE8E6] font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Sign out of account
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: HELP */}
          {view === "help" && (
            <div className="space-y-4 max-w-[1200px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-[#2F49D1] hover:text-[#1E2F8F] flex items-center gap-1.5 cursor-pointer"
              >
                <span>&larr; Back to overview</span>
              </button>
              <div className="bg-white rounded-2xl border border-[#DCE2EE] p-6 space-y-4">
                <h2 className="text-lg font-semibold text-[#0F1A33]">Emergency Helplines & Support</h2>
                <p className="text-sm text-[#46526B]">
                  If you are in immediate life-threatening danger, contact local emergency services immediately:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="p-4 rounded-xl border border-[#F5C2C0] bg-[#FDF2F2] text-center">
                    <div className="text-2xl font-bold font-mono text-[#B42318]">100 / 112</div>
                    <div className="text-xs text-[#0F1A33] font-semibold mt-1">Police</div>
                  </div>
                  <div className="p-4 rounded-xl border border-[#F1D4A5] bg-[#FFF8EB] text-center">
                    <div className="text-2xl font-bold font-mono text-[#8F530B]">101</div>
                    <div className="text-xs text-[#0F1A33] font-semibold mt-1">Fire Rescue</div>
                  </div>
                  <div className="p-4 rounded-xl border border-[#A7DFC5] bg-[#EEF9F3] text-center">
                    <div className="text-2xl font-bold font-mono text-[#11643D]">102 / 108</div>
                    <div className="text-xs text-[#0F1A33] font-semibold mt-1">Ambulance</div>
                  </div>
                  <div className="p-4 rounded-xl border border-[#BDD0F6] bg-[#EDF2FD] text-center">
                    <div className="text-2xl font-bold font-mono text-[#1E2F8F]">1078</div>
                    <div className="text-xs text-[#0F1A33] font-semibold mt-1">Disaster Helpline</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Mobile Fixed Bottom Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#DCE2EE] z-30 py-2 px-3 flex justify-around items-center"
        >
          <button
            type="button"
            onClick={handleGoToOverview}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "overview" ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
            }`}
          >
            <LayoutDashboardIcon size={20} />
            <span>Overview</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenFormWithCategory()}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "create" ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
            }`}
          >
            <CirclePlusIcon size={20} />
            <span>Report</span>
          </button>

          <button
            type="button"
            onClick={handleGoToList}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "list" || view === "detail" ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
            }`}
          >
            <ClipboardListIcon size={20} />
            <span>My Reports</span>
          </button>

          <button
            type="button"
            onClick={() => setView("nearby")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "nearby" ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
            }`}
          >
            <MapPinIcon size={20} />
            <span>Nearby Help</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
