import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  Box,
  ChevronRight,
  Cloud,
  Cpu,
  GitBranch,
  GitMerge,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  Server,
  Settings,
  Sun,
  User,
  X
} from "lucide-react";
import { useApiStatus } from "../context/ApiStatusContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { StatusBadge } from "./StatusBadge.jsx";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/pipelines", label: "CI/CD Pipeline", icon: GitBranch },
  { to: "/docker", label: "Docker", icon: Box },
  { to: "/kubernetes", label: "Kubernetes", icon: Server },
  { to: "/argocd", label: "Argo CD", icon: GitMerge },
  { to: "/monitoring", label: "Monitoring", icon: Cpu },
  { to: "/infrastructure", label: "Infrastructure", icon: Cloud },
  { to: "/activity", label: "Activity", icon: Activity },
  { to: "/settings", label: "Settings", icon: Settings }
];

export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { status, health, triggerRefresh } = useApiStatus();
  const location = useLocation();

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.to === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.to)
    ) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-midnight-950 dark:text-slate-100">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-midnight-700/80 dark:bg-midnight-900 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-midnight-700/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-ocean-500 to-ocean-700 text-white shadow-sm">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                NexOps
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                DevOps Platform
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-midnight-800 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-ocean-500/10 text-ocean-600 dark:bg-ocean-500/15 dark:text-ocean-400"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-midnight-800 dark:hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 dark:border-midnight-700/80">
          <div className="card-subtle p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                Environment
              </span>
              <span className="font-mono text-ocean-600 dark:text-ocean-400">
                {health?.environment || "local"}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>API Version</span>
              <span className="font-mono">{health?.version || "0.2.0"}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-midnight-700/80 dark:bg-midnight-900/95 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-midnight-800 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
              <span className="hidden font-semibold text-slate-700 dark:text-slate-200 sm:inline">
                NexOps
              </span>
              <ChevronRight className="hidden h-4 w-4 text-slate-400 sm:inline" />
              <span className="truncate font-medium text-slate-900 dark:text-white">
                {currentNav.label}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:block" title="Backend API connection status">
              <StatusBadge
                status={status}
                label={
                  status === "connected"
                    ? "API Connected"
                    : status === "checking"
                      ? "Checking API"
                      : "API Offline"
                }
              />
            </div>

            <button
              type="button"
              onClick={triggerRefresh}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200 dark:hover:bg-midnight-800"
              aria-label="Refresh data"
              title="Refresh active view"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 transition hover:bg-slate-100 dark:border-midnight-700 dark:bg-midnight-850 dark:text-slate-200 dark:hover:bg-midnight-800"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </button>

            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-midnight-700 dark:bg-midnight-850">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-ocean-500/15 text-ocean-600 dark:text-ocean-400">
                <User className="h-3.5 w-3.5" />
              </div>
              <div className="hidden text-left leading-tight md:block">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Rev0nix
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Platform SRE
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
