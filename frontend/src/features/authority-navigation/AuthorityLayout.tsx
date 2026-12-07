import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { BrandMark } from "../../shared/components/BrandMark";
import { useAuthContext } from "../auth/AuthContext";
import {
  LayoutDashboardIcon,
  ClipboardListIcon,
  MapPinIcon,
  TruckIcon,
  Building2Icon,
  SparklesIcon,
  HistoryIcon,
  SettingsIcon,
  BellIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
} from "../../shared/components/icons";

export function AuthorityLayout() {
  const { user, logout } = useAuthContext();
  const navigate = useNavigate();
  const location = useLocation();

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("disasterai_authority_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("disasterai_authority_sidebar_collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const getSubpageTitle = () => {
    if (location.pathname.includes("/incidents")) return "Incidents";
    if (location.pathname.includes("/resources")) return "Resources";
    if (location.pathname.includes("/hospitals")) return "Hospitals";
    return "Dashboard";
  };

  return (
    <div className="min-h-dvh w-full flex bg-[#F6F8FC] text-[#0F1A33] font-sans">
      {/* Desktop Left Sidebar */}
      <aside
        className={`border-r border-[#DCE2EE] bg-white hidden md:flex flex-col shrink-0 h-dvh sticky top-0 transition-all duration-200 ease-in-out ${
          isSidebarCollapsed
            ? "w-0 p-0 border-r-0 overflow-hidden opacity-0 pointer-events-none"
            : "w-64 overflow-hidden opacity-100"
        }`}
        aria-hidden={isSidebarCollapsed}
      >
        <div className="flex-1 overflow-y-auto min-w-[216px] p-5 pb-0 space-y-6">
          {/* Brand Logo & Collapse Toggle */}
          <div className="flex items-center justify-between px-2 py-1">
            <Link
              to="/authority"
              className="flex items-center gap-2.5 min-w-0 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A33D] rounded-xl"
              title="Go to Dashboard"
            >
              <BrandMark />
              <div className="min-w-0">
                <span className="font-semibold text-base tracking-tight block text-[#0F1A33] group-hover:text-[#1E2F8F] transition-colors truncate">
                  DisasterAI
                </span>
                <span className="text-xs text-[#46526B] font-medium block -mt-0.5 truncate">
                  Response Coordination
                </span>
              </div>
            </Link>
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
              OPERATIONS
            </div>
            <nav className="space-y-1" aria-label="Authority navigation">
              <NavLink
                to="/authority"
                end
                id="nav-dashboard"
                className={({ isActive }) =>
                  `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[#EDF2FD] text-[#1E2F8F]"
                      : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                  }`
                }
              >
                <LayoutDashboardIcon size={18} />
                <span>Dashboard</span>
              </NavLink>

              <NavLink
                to="/authority/incidents"
                id="nav-incidents"
                className={({ isActive }) =>
                  `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[#EDF2FD] text-[#1E2F8F]"
                      : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                  }`
                }
              >
                <ClipboardListIcon size={18} />
                <span>Incidents</span>
              </NavLink>

              <a
                href="/authority#live-map"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33] transition-colors"
              >
                <MapPinIcon size={18} className="text-[#5A657C]" />
                <span>Live Map</span>
              </a>

              <NavLink
                to="/authority/resources"
                id="nav-resources"
                className={({ isActive }) =>
                  `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[#EDF2FD] text-[#1E2F8F]"
                      : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                  }`
                }
              >
                <TruckIcon size={18} />
                <span>Resources</span>
              </NavLink>

              <NavLink
                to="/authority/hospitals"
                id="nav-hospitals"
                className={({ isActive }) =>
                  `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-[#EDF2FD] text-[#1E2F8F]"
                      : "text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33]"
                  }`
                }
              >
                <Building2Icon size={18} />
                <span>Hospitals</span>
              </NavLink>

              <a
                href="/authority#ai-recommendations"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33] transition-colors"
              >
                <SparklesIcon size={18} className="text-[#5A657C]" />
                <span>AI Recommendations</span>
              </a>

              <a
                href="/authority#incidents"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#46526B] hover:bg-[#F6F8FC] hover:text-[#0F1A33] transition-colors"
              >
                <HistoryIcon size={18} className="text-[#5A657C]" />
                <span>History & Audit</span>
              </a>

              <div className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#7A869D] cursor-not-allowed">
                <SettingsIcon size={18} className="text-[#9AA5B8]" />
                <span>Settings</span>
              </div>
            </nav>
          </div>
        </div>

        {/* Profile card */}
        <div className="shrink-0 p-5 pt-3 min-w-[216px]">
          <div className="bg-[#F6F8FC] rounded-2xl p-3 border border-[#DCE2EE] flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#EDF2FD] text-[#1E2F8F] flex items-center justify-center font-semibold text-xs shrink-0">
                <Building2Icon size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#0F1A33] truncate">Control Room</div>
                <div className="text-[11px] text-[#46526B] font-medium truncate">{user?.name || "Disaster Authority"}</div>
              </div>
            </div>
            <button
              type="button"
              id="authority-logout"
              onClick={handleLogout}
              className="text-xs font-semibold text-[#46526B] hover:text-[#B42318] px-2 py-1 rounded transition-colors cursor-pointer"
              title="Sign out"
            >
              Exit
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace Canvas */}
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        {/* Top Header Bar */}
        <header className="flex items-center justify-between px-4 md:px-8 py-3.5 bg-white border-b border-[#DCE2EE] sticky top-0 z-20">
          <div className="flex items-center gap-3 text-xs text-[#46526B] font-medium min-w-0">
            <Link
              to="/authority"
              className="md:hidden flex items-center shrink-0 cursor-pointer"
              title="Go to Dashboard"
              aria-label="DisasterAI dashboard"
            >
              <BrandMark />
            </Link>
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#46526B] hover:text-[#0F1A33] hover:bg-[#F6F8FC] border border-[#DCE2EE] transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              id="authority-sidebar-toggle"
            >
              {isSidebarCollapsed ? <PanelLeftOpenIcon size={18} /> : <PanelLeftCloseIcon size={18} />}
            </button>
            <div className="flex items-center gap-2 truncate">
              <span className="font-semibold text-[#33405C]">Control Room</span>
              <span>&gt;</span>
              <span className="text-[#1E2F8F] font-semibold">{getSubpageTitle()}</span>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="bg-[#EEF9F3] text-[#11643D] border border-[#A7DFC5] text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
              <span>System Online</span>
            </div>

            <span className="text-xs text-[#5A657C] hidden sm:inline">
              Live synchronized
            </span>

            <button
              type="button"
              className="w-8 h-8 rounded-full border border-[#DCE2EE] flex items-center justify-center text-[#46526B] hover:text-[#0F1A33]"
              title="Notifications"
            >
              <BellIcon size={16} />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-medium text-[#46526B] hover:text-[#B42318] md:hidden"
            >
              Sign out
            </button>
          </div>
        </header>

        {/* Content View */}
        <main className="flex-1 w-full min-w-0 p-4 md:p-8 pb-20 md:pb-8 overflow-y-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile authority navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#DCE2EE] px-3 py-2 flex items-center justify-around"
        >
          <NavLink
            to="/authority"
            end
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors ${
                isActive ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
              }`
            }
          >
            <LayoutDashboardIcon size={20} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/authority/incidents"
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors ${
                isActive ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
              }`
            }
          >
            <ClipboardListIcon size={20} />
            <span>Incidents</span>
          </NavLink>

          <NavLink
            to="/authority/resources"
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors ${
                isActive ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
              }`
            }
          >
            <TruckIcon size={20} />
            <span>Resources</span>
          </NavLink>

          <NavLink
            to="/authority/hospitals"
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors ${
                isActive ? "text-[#2F49D1]" : "text-[#5A657C] hover:text-[#0F1A33]"
              }`
            }
          >
            <Building2Icon size={20} />
            <span>Hospitals</span>
          </NavLink>
        </nav>
      </div>
    </div>
  );
}
