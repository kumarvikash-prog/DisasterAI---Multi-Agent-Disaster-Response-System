import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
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
    <div className="min-h-dvh w-full flex bg-[#F3F6FA] text-[#172B45] font-sans">
      {/* Desktop Left Sidebar (Screen 3 Reference) */}
      <aside
        className={`border-r border-[#DFE6EF] bg-white hidden md:flex flex-col shrink-0 h-dvh sticky top-0 transition-all duration-200 ease-in-out ${
          isSidebarCollapsed
            ? "w-0 p-0 border-r-0 overflow-hidden opacity-0 pointer-events-none"
            : "w-64 overflow-hidden opacity-100"
        }`}
        aria-hidden={isSidebarCollapsed}
      >
        {/* Scrollable nav area — grows to fill available space and scrolls when overflow */}
        <div className="flex-1 overflow-y-auto min-w-[216px] p-5 pb-0 space-y-6">
          {/* Brand Logo & Collapse Toggle */}
          <div className="flex items-center justify-between px-2 py-1">
            <Link
              to="/authority"
              className="flex items-center gap-3 min-w-0 group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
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
                  Response Coordination
                </span>
              </div>
            </Link>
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
                      ? "bg-blue-50 text-blue-700 font-bold"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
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
                      ? "bg-blue-50 text-blue-700 font-bold"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`
                }
              >
                <ClipboardListIcon size={18} />
                <span>Incidents</span>
              </NavLink>

              <a
                href="/authority#live-map"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <MapPinIcon size={18} className="text-slate-400" />
                <span>Live Map</span>
              </a>

              <NavLink
                to="/authority/resources"
                id="nav-resources"
                className={({ isActive }) =>
                  `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive
                      ? "bg-blue-50 text-blue-700 font-bold"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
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
                      ? "bg-blue-50 text-blue-700 font-bold"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`
                }
              >
                <Building2Icon size={18} />
                <span>Hospitals</span>
              </NavLink>

              <a
                href="/authority#ai-recommendations"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <SparklesIcon size={18} className="text-slate-400" />
                <span>AI Recommendations</span>
              </a>

              <a
                href="/authority#incidents"
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <HistoryIcon size={18} className="text-slate-400" />
                <span>History & Audit</span>
              </a>

              <div className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-400 cursor-not-allowed">
                <SettingsIcon size={18} className="text-slate-300" />
                <span>Settings</span>
              </div>
            </nav>
          </div>
        </div>

        {/* Profile card is always visible at bottom — not inside the scrollable div */}
        <div className="shrink-0 p-5 pt-3 min-w-[216px]">
        <div className="bg-[#F8FAFC] rounded-2xl p-3 border border-[#DFE6EF] flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
              <Building2Icon size={16} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#172B45] truncate">Control Room</div>
              <div className="text-[10px] text-slate-500 font-medium truncate">{user?.name || "Disaster Authority"}</div>
            </div>
          </div>
          <button
            type="button"
            id="authority-logout"
            onClick={handleLogout}
            className="text-xs font-semibold text-slate-500 hover:text-red-600 px-2 py-1 rounded transition-colors"
            title="Sign out"
          >
            Exit
          </button>
        </div>
        </div>
      </aside>

      {/* Main Workspace Canvas */}
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        {/* Top Header Bar (Screen 3) */}
        <header className="flex items-center justify-between px-4 md:px-8 py-3.5 bg-white/80 backdrop-blur border-b border-[#DFE6EF] sticky top-0 z-20">
          <div className="flex items-center gap-3 text-xs text-slate-500 font-medium min-w-0">
            <Link
              to="/authority"
              className="md:hidden flex items-center shrink-0 cursor-pointer"
              title="Go to Dashboard"
            >
              <img
                src="/favicon.png"
                alt="DisasterAI Logo"
                className="w-7 h-7 object-contain"
              />
            </Link>
            <button
              type="button"
              onClick={toggleSidebar}
              className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 shadow-2xs transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              id="authority-sidebar-toggle"
            >
              {isSidebarCollapsed ? <PanelLeftOpenIcon size={18} /> : <PanelLeftCloseIcon size={18} />}
            </button>
            <div className="flex items-center gap-2 truncate">
              <span className="font-semibold text-slate-700">Control Room</span>
              <span>&gt;</span>
              <span className="text-blue-700 font-bold">{getSubpageTitle()}</span>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>System Online</span>
            </div>

            <span className="text-xs text-slate-400 hidden sm:inline">
              Live synchronized
            </span>

            <button
              type="button"
              className="w-8 h-8 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:border-slate-300"
              title="Notifications"
            >
              <BellIcon size={16} />
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="text-xs font-medium text-slate-600 hover:text-red-600 md:hidden"
            >
              Sign out
            </button>
          </div>
        </header>

        {/* Content View */}
        <main className="flex-1 w-full min-w-0 p-4 md:p-8 pb-20 md:pb-8 overflow-y-auto">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation (< 768px) */}
        <nav
          aria-label="Mobile authority navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DFE6EF] px-3 py-2 flex items-center justify-around shadow-lg"
        >
          <NavLink
            to="/authority"
            end
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 text-[11px] font-semibold transition-colors ${
                isActive ? "text-blue-700 font-bold" : "text-slate-500 hover:text-slate-800"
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
                isActive ? "text-blue-700 font-bold" : "text-slate-500 hover:text-slate-800"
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
                isActive ? "text-blue-700 font-bold" : "text-slate-500 hover:text-slate-800"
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
                isActive ? "text-blue-700 font-bold" : "text-slate-500 hover:text-slate-800"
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
