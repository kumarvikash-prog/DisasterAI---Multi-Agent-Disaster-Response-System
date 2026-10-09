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
          bg: "bg-blue-50 text-blue-700 border-blue-200",
          dot: "bg-blue-600",
        };
      case "Dispatched":
        return {
          bg: "bg-amber-50 text-amber-800 border-amber-200",
          dot: "bg-amber-600",
        };
      case "Resolved":
        return {
          bg: "bg-emerald-50 text-emerald-800 border-emerald-200",
          dot: "bg-emerald-600",
        };
      case "Not Confirmed":
        return {
          bg: "bg-slate-100 text-slate-700 border-slate-200",
          dot: "bg-slate-400",
        };
      default:
        return {
          bg: "bg-blue-50 text-blue-700 border-blue-200",
          dot: "bg-blue-600",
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
    <div className="min-h-dvh w-full flex bg-[#F3F6FA] text-[#172B45] font-sans">
      {/* Desktop Navigation Sidebar (Figma Reference) */}
      <aside
        className={`border-r border-[#DFE6EF] bg-white hidden md:flex flex-col justify-between shrink-0 min-h-dvh transition-all duration-200 ease-in-out ${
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
              className="flex items-center gap-3 min-w-0 group cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
              title="Go to Dashboard"
            >
              <img
                src="/favicon.png"
                alt="DisasterAI Logo"
                className="w-9 h-9 object-contain shrink-0 transition-transform group-hover:scale-105"
              />
              <div className="min-w-0">
                <span className="font-bold text-lg tracking-tight block text-[#172B45] group-hover:text-blue-700 transition-colors truncate">
                  DisasterAI
                </span>
                <span className="text-xs text-slate-500 font-medium block -mt-0.5 truncate">
                  Citizen Portal
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={toggleSidebar}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 ml-1"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftCloseIcon size={18} />
            </button>
          </div>

          {/* Navigation Items */}
          <div>
            <div className="px-3 mb-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              YOUR PORTAL
            </div>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={handleGoToOverview}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  view === "overview"
                    ? "bg-blue-50 text-blue-700 font-bold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <LayoutDashboardIcon size={18} className={view === "overview" ? "text-blue-600" : "text-slate-400"} />
                <span>Overview</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenFormWithCategory()}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  view === "create"
                    ? "bg-blue-50 text-blue-700 font-bold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <CirclePlusIcon size={18} className={view === "create" ? "text-blue-600" : "text-slate-400"} />
                <span>Report Emergency</span>
              </button>

              <button
                type="button"
                onClick={handleGoToList}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  view === "list" || view === "detail"
                    ? "bg-blue-50 text-blue-700 font-bold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <ClipboardListIcon size={18} className={view === "list" || view === "detail" ? "text-blue-600" : "text-slate-400"} />
                <span>My Reports</span>
              </button>

              <button
                type="button"
                onClick={() => setView("nearby")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  view === "nearby"
                    ? "bg-blue-50 text-blue-700 font-bold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <MapPinIcon size={18} className={view === "nearby" ? "text-blue-600" : "text-slate-400"} />
                <span>Nearby Help</span>
              </button>

              <button
                type="button"
                onClick={() => setView("profile")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  view === "profile"
                    ? "bg-blue-50 text-blue-700 font-bold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <UserIcon size={18} className={view === "profile" ? "text-blue-600" : "text-slate-400"} />
                <span>Profile</span>
              </button>

              <button
                type="button"
                onClick={() => setView("help")}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                  view === "help"
                    ? "bg-blue-50 text-blue-700 font-bold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <HelpCircleIcon size={18} className={view === "help" ? "text-blue-600" : "text-slate-400"} />
                <span>Help</span>
              </button>
            </nav>
          </div>
        </div>

        {/* Bottom Profile Card */}
        <div className="bg-[#F8FAFC] rounded-2xl p-3 border border-[#DFE6EF] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
              {user?.name ? user.name[0].toUpperCase() : "C"}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#172B45] truncate">{user?.name || "Citizen"}</div>
              <div className="text-[10px] text-emerald-700 font-medium">Verified account</div>
            </div>
          </div>
          <button
            type="button"
            id="citizen-logout"
            onClick={handleLogout}
            className="text-xs font-semibold text-slate-500 hover:text-red-600 px-2 py-1 rounded transition-colors"
            title="Sign out"
          >
            Exit
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        {/* Mobile Top Header (Screen 4) */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-[#DFE6EF] sticky top-0 z-20">
          <button
            type="button"
            onClick={handleGoToOverview}
            className="flex items-center gap-2.5 cursor-pointer text-left"
            title="Go to Overview"
          >
            <img
              src="/favicon.png"
              alt="DisasterAI Logo"
              className="w-8 h-8 object-contain shrink-0"
            />
            <span className="font-bold text-base text-[#172B45]">DisasterAI</span>
          </button>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setView("help")}
              className="text-xs font-medium text-slate-600 hover:text-blue-600"
            >
              Help
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-medium text-slate-600 hover:text-red-600"
            >
              Sign out
            </button>
          </div>
        </header>

        {/* Desktop Breadcrumbs Bar (Screens 1 & 2) */}
        <div className="hidden md:flex items-center justify-between px-6 py-3 bg-white/70 backdrop-blur border-b border-[#DFE6EF] sticky top-0 z-10">
          <div className="text-xs text-slate-500 flex items-center gap-3 font-medium min-w-0">
            <button
              type="button"
              onClick={toggleSidebar}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 shadow-2xs transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              id="citizen-sidebar-toggle"
            >
              {isSidebarCollapsed ? <PanelLeftOpenIcon size={18} /> : <PanelLeftCloseIcon size={18} />}
            </button>
            <div className="flex items-center gap-2 truncate">
              <span>Citizen Portal</span>
              <span>&gt;</span>
              <span className="text-slate-800 font-semibold capitalize">
                {view === "create" ? "Report Emergency" : view === "detail" ? "Report Details" : view}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Verified account</span>
            </div>
            <button
              type="button"
              className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:border-slate-300"
              title="Notifications"
            >
              <BellIcon size={16} />
            </button>
          </div>
        </div>

        {/* Workspace Content */}
        <main className="flex-1 w-full min-w-0 p-4 md:p-8 pb-24 md:pb-8">
          {/* VIEW: OVERVIEW (Screens 1 & 4) */}
          {view === "overview" && (
            <div className="space-y-6 max-w-[1440px] mx-auto">
              {/* Mobile Status Tag */}
              <div className="md:hidden flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">CITIZEN PORTAL</span>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Verified
                </span>
              </div>

              {/* Page Title Block */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl md:text-3xl font-extrabold text-[#172B45] tracking-tight">
                    How can we help?
                  </h1>
                  <p className="text-sm md:text-base text-slate-500 mt-1">
                    Report an emergency or track the help you've requested.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGoToList}
                  className="hidden md:inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#DFE6EF] rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 shadow-sm transition-colors self-start md:self-auto"
                >
                  <ClipboardListIcon size={16} className="text-blue-600" />
                  <span>Track my reports</span>
                </button>
              </div>

              {/* Two Column Grid: Emergency Action & Location */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Left Card: Report an Emergency (Screens 1 & 4) */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-[#DFE6EF] p-5 md:p-6 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-blue-700 font-bold text-base md:text-lg mb-1.5">
                      <CirclePlusIcon size={22} className="text-blue-600" />
                      <span>Report an emergency</span>
                    </div>
                    <p className="text-xs md:text-sm text-slate-500 mb-4">
                      Share location, type and details with the response authority for assessment.
                    </p>

                    <button
                      type="button"
                      id="report-emergency-btn"
                      onClick={() => handleOpenFormWithCategory()}
                      className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold rounded-xl text-sm md:text-base shadow-sm transition-colors flex items-center justify-center gap-2 mb-5"
                    >
                      <CirclePlusIcon size={18} />
                      <span>Report an emergency</span>
                    </button>

                    <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2.5">
                      Or choose an emergency type
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("accident")}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 transition-all text-xs md:text-sm font-semibold group"
                      >
                        <div className="flex items-center gap-2">
                          <CarIcon size={16} className="text-blue-600" />
                          <span>Accident</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-slate-400 group-hover:text-blue-600" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("fire")}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 transition-all text-xs md:text-sm font-semibold group"
                      >
                        <div className="flex items-center gap-2">
                          <FlameIcon size={16} className="text-amber-600" />
                          <span>Fire</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-slate-400 group-hover:text-blue-600" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("flood")}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 transition-all text-xs md:text-sm font-semibold group"
                      >
                        <div className="flex items-center gap-2">
                          <WavesIcon size={16} className="text-cyan-600" />
                          <span>Flood</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-slate-400 group-hover:text-blue-600" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("medical")}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 transition-all text-xs md:text-sm font-semibold group"
                      >
                        <div className="flex items-center gap-2">
                          <HeartPulseIcon size={16} className="text-red-500" />
                          <span>Medical</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-slate-400 group-hover:text-blue-600" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("collapse")}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 transition-all text-xs md:text-sm font-semibold group"
                      >
                        <div className="flex items-center gap-2">
                          <Building2Icon size={16} className="text-indigo-600" />
                          <span>Collapse</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-slate-400 group-hover:text-blue-600" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFormWithCategory("other")}
                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-700 transition-all text-xs md:text-sm font-semibold group"
                      >
                        <div className="flex items-center gap-2">
                          <EllipsisIcon size={16} className="text-slate-500" />
                          <span>Other</span>
                        </div>
                        <ChevronRightIcon size={14} className="text-slate-400 group-hover:text-blue-600" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Card: Current Location & Zone (Screens 1 & 4) */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-[#DFE6EF] p-5 md:p-6 shadow-sm flex flex-col justify-between">
                  <div>
                    {/* Schematic map placeholder */}
                    <div className="h-28 md:h-32 rounded-xl bg-slate-100 border border-slate-200 relative overflow-hidden mb-4 p-3 flex flex-col justify-between">
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-bold bg-white/90 px-2 py-0.5 rounded text-slate-600 border border-slate-200">
                          North Zone
                        </span>
                        <span className="text-[10px] font-bold bg-white/90 px-2 py-0.5 rounded text-slate-600 border border-slate-200">
                          East Bypass
                        </span>
                      </div>
                      <div className="flex justify-between items-end">
                        <span className="text-[10px] font-bold bg-white/90 px-2 py-0.5 rounded text-slate-600 border border-slate-200">
                          Central District
                        </span>
                        <span className="text-[9px] text-slate-400 font-medium">
                          Illustrative map · not geographic data
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2 font-bold text-base text-[#172B45]">
                        <MapPinIcon size={18} className="text-blue-600" />
                        <span>Current location</span>
                      </div>
                      <span className="text-xs text-slate-500 font-medium">
                        {locationStatus === "confirmed" ? (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Confirmed
                          </span>
                        ) : locationStatus === "locating" ? (
                          "Acquiring GPS..."
                        ) : (
                          "Not confirmed"
                        )}
                      </span>
                    </div>

                    <p className="text-xs md:text-sm text-slate-500 mb-4">
                      {detectedLocation
                        ? `Coordinates detected: ${detectedLocation}`
                        : "Share only with your permission. Confirm your location or enter it manually in the report."}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:border-blue-400 hover:bg-blue-50/30 text-slate-700 font-semibold rounded-xl text-xs md:text-sm shadow-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <LocateFixedIcon size={16} className="text-blue-600" />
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

              {/* Recent Reports Section (Screens 1 & 4) */}
              <div className="bg-white rounded-2xl border border-[#DFE6EF] p-5 md:p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-[#172B45]">Recent reports</h2>
                  <button
                    type="button"
                    onClick={handleGoToList}
                    className="text-xs md:text-sm font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
                  >
                    <span>View all</span>
                    <ChevronRightIcon size={14} />
                  </button>
                </div>

                {isLoading ? (
                  <div className="py-8 text-center text-sm text-slate-500">
                    Loading recent reports…
                  </div>
                ) : isError ? (
                  <div className="p-4 bg-red-50 text-red-700 rounded-xl text-xs border border-red-200">
                    {error?.message || "Unable to load reports. Please check your connection."}
                  </div>
                ) : reports.length === 0 ? (
                  <div className="py-8 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
                    <p className="text-sm font-medium text-slate-600">No emergency reports submitted yet.</p>
                    <p className="text-xs text-slate-400 mt-1">When you submit an emergency report, tracking updates will appear here.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {reports.slice(0, 3).map((rep) => {
                      const Icon = getCategoryIcon(rep.description);
                      const badge = getStatusBadge(rep.citizen_status);
                      return (
                        <div
                          key={rep.id}
                          onClick={() => handleSelectReport(rep.id)}
                          className="py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/80 px-2 rounded-xl transition-colors group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                              <Icon size={18} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#172B45] truncate">
                                {rep.description.length > 50 ? `${rep.description.slice(0, 50)}...` : rep.description}
                              </div>
                              <div className="text-xs text-slate-400 flex items-center gap-2">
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
                            <span className="text-xs text-slate-400 hidden sm:inline">
                              {formatReportTimestamp(rep.created_at)}
                            </span>
                            <ChevronRightIcon size={16} className="text-slate-400 group-hover:text-blue-600" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Notification Footer Notice */}
                <div className="pt-2 flex items-center gap-2 text-xs text-slate-500 bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                  <BellIcon size={16} className="text-blue-600 shrink-0" />
                  <span>You'll be notified when a report is reviewed or its status changes.</span>
                </div>
              </div>

              {/* What Happens After You Report? Section (Screens 1 & 4) */}
              <div className="bg-white rounded-2xl border border-[#DFE6EF] p-5 md:p-6 shadow-sm">
                <h2 className="text-lg font-bold text-[#172B45] mb-5">What happens after you report?</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-xs shrink-0">
                      1
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#172B45]">You report</div>
                      <div className="text-xs text-slate-500 mt-0.5">Share the location, type and useful details.</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-xs shrink-0">
                      2
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#172B45]">Response team reviews</div>
                      <div className="text-xs text-slate-500 mt-0.5">The authority assesses the report and its priority.</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-xs shrink-0">
                      3
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#172B45]">Help is coordinated</div>
                      <div className="text-xs text-slate-500 mt-0.5">Suitable resources and nearby facilities are considered.</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-xs shrink-0">
                      4
                    </div>
                    <div>
                      <div className="text-sm font-bold text-[#172B45]">You receive updates</div>
                      <div className="text-xs text-slate-500 mt-0.5">Track your report through to resolution.</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: CREATE (Screen 2 — Emergency Report Desktop) */}
          {view === "create" && (
            <div className="space-y-4 max-w-[1440px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5 mb-2"
              >
                <span>&larr; Back to overview</span>
              </button>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Form Card on Left */}
                <div className="lg:col-span-8">
                  <ReportForm
                    onSuccess={handleReportCreated}
                    onCancel={handleCancelForm}
                    initialCategory={selectedCategory}
                  />
                </div>

                {/* Supplementary Panels on Right (Screen 2) */}
                <div className="lg:col-span-4 space-y-4">
                  {/* Safety Card */}
                  <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 shadow-sm">
                    <div className="flex items-center gap-2 text-blue-800 font-bold text-sm mb-1.5">
                      <ShieldPlusIcon size={18} className="text-blue-600" />
                      <span>Your safety comes first</span>
                    </div>
                    <p className="text-xs text-blue-900/80 leading-relaxed">
                      Report only when it's safe. Don't approach hazards to take a photo or video. Follow the directions of on-scene emergency workers.
                    </p>
                  </div>

                  {/* Before You Submit Card */}
                  <div className="bg-white border border-[#DFE6EF] rounded-2xl p-5 shadow-sm space-y-3">
                    <h3 className="text-sm font-bold text-[#172B45]">Before you submit</h3>
                    <ul className="space-y-2 text-xs text-slate-600">
                      <li className="flex items-center gap-2">
                        <CheckIcon size={14} className="text-emerald-600" />
                        <span>Choose the emergency type.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckIcon size={14} className="text-emerald-600" />
                        <span>Confirm the emergency location.</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckIcon size={14} className="text-emerald-600" />
                        <span>Describe what is happening.</span>
                      </li>
                    </ul>
                  </div>

                  {/* What Happens Next Card */}
                  <div className="bg-white border border-[#DFE6EF] rounded-2xl p-5 shadow-sm space-y-2.5">
                    <h3 className="text-sm font-bold text-[#172B45]">What happens next?</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      The response team reviews your report and its priority. Resources are coordinated after assessment.
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Track review and status updates in My Reports.
                    </p>
                    <div className="pt-2">
                      <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200">
                        • Authority assessment
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: LIST (All Reports) */}
          {view === "list" && (
            <div className="space-y-4 max-w-[1440px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5"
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

          {/* VIEW: DETAIL (Report Details) */}
          {view === "detail" && selectedReportId && (
            <div className="space-y-4 max-w-[1440px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5"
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
            <div className="space-y-4 max-w-[1440px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5"
              >
                <span>&larr; Back to overview</span>
              </button>
              <div className="bg-white rounded-2xl border border-[#DFE6EF] p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-lg font-bold text-[#172B45]">
                  <MapPinIcon size={20} className="text-blue-600" />
                  <span>Nearby Emergency Resources & Safe Zones</span>
                </div>
                <p className="text-sm text-slate-500">
                  During emergency situations, the authority dispatches response units from regional dispatch centers.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                    <div className="font-bold text-sm text-[#172B45]">Civil Hospital Bhopal</div>
                    <div className="text-xs text-slate-500 mt-1">24/7 Emergency Trauma Center · 4.2 km</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                    <div className="font-bold text-sm text-[#172B45]">Central Fire Station</div>
                    <div className="text-xs text-slate-500 mt-1">Rapid response & rescue unit · 2.8 km</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50">
                    <div className="font-bold text-sm text-[#172B45]">City Disaster Safe Shelter #4</div>
                    <div className="text-xs text-slate-500 mt-1">Designated civic shelter · 1.5 km</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: PROFILE */}
          {view === "profile" && (
            <div className="space-y-4 max-w-[1440px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5"
              >
                <span>&larr; Back to overview</span>
              </button>
              <div className="bg-white rounded-2xl border border-[#DFE6EF] p-6 shadow-sm max-w-xl space-y-4">
                <h2 className="text-lg font-bold text-[#172B45]">Citizen Account Profile</h2>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-slate-400 text-xs block">Full Name</span>
                    <span className="font-semibold text-slate-800">{user?.name || "Citizen"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-xs block">Email Address</span>
                    <span className="font-semibold text-slate-800">{user?.email || "—"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-xs block">Role</span>
                    <span className="font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-xs">
                      {user?.role || "CITIZEN"}
                    </span>
                  </div>
                </div>
                <div className="pt-4 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-4 py-2 bg-red-50 text-red-700 hover:bg-red-100 font-semibold rounded-xl text-xs transition-colors"
                  >
                    Sign out of account
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VIEW: HELP */}
          {view === "help" && (
            <div className="space-y-4 max-w-[1440px] mx-auto">
              <button
                type="button"
                onClick={handleBackToOverview}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1.5"
              >
                <span>&larr; Back to overview</span>
              </button>
              <div className="bg-white rounded-2xl border border-[#DFE6EF] p-6 shadow-sm space-y-4">
                <h2 className="text-lg font-bold text-[#172B45]">Emergency Helplines & Support</h2>
                <p className="text-sm text-slate-500">
                  If you are in immediate life-threatening danger, contact local emergency services immediately:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="p-4 rounded-xl border border-red-200 bg-red-50/50 text-center">
                    <div className="text-2xl font-black text-red-700">100 / 112</div>
                    <div className="text-xs text-red-800 font-semibold mt-1">Police</div>
                  </div>
                  <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 text-center">
                    <div className="text-2xl font-black text-amber-700">101</div>
                    <div className="text-xs text-amber-800 font-semibold mt-1">Fire Rescue</div>
                  </div>
                  <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 text-center">
                    <div className="text-2xl font-black text-emerald-700">102 / 108</div>
                    <div className="text-xs text-emerald-800 font-semibold mt-1">Ambulance</div>
                  </div>
                  <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 text-center">
                    <div className="text-2xl font-black text-blue-700">1078</div>
                    <div className="text-xs text-blue-800 font-semibold mt-1">Disaster Helpline</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Mobile Fixed Bottom Navigation Bar (Screen 4) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#DFE6EF] z-30 py-2 px-3 flex justify-around items-center shadow-lg"
        >
          <button
            type="button"
            onClick={handleGoToOverview}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "overview" ? "text-blue-600" : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <LayoutDashboardIcon size={20} />
            <span>Overview</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenFormWithCategory()}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "create" ? "text-blue-600" : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <CirclePlusIcon size={20} />
            <span>Report</span>
          </button>

          <button
            type="button"
            onClick={handleGoToList}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "list" || view === "detail" ? "text-blue-600" : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <ClipboardListIcon size={20} />
            <span>My Reports</span>
          </button>

          <button
            type="button"
            onClick={() => setView("nearby")}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold py-1 px-2 transition-colors ${
              view === "nearby" ? "text-blue-600" : "text-slate-400 hover:text-slate-600"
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
