"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  RotateCcw,
  X,
  type LucideIcon,
} from "lucide-react"
import { Logo } from "./Logo"
import { useDemo } from "@/lib/demo-store"
import { useAuth } from "@/lib/auth-context"
import { normalizeRole } from "@/lib/auth"

export interface ShellNavItem {
  id: string
  label: string
  icon: LucideIcon
  badge?: number
  href?: string
}

interface AppShellProps {
  portalLabel: string
  portalSubtitle: string
  userLabel: string
  userRole: string
  navItems: ShellNavItem[]
  activeId: string
  onSelectNav: (id: string) => void
  children: ReactNode
  sidebarTheme?: "dark" | "light"
  headerExtra?: ReactNode
  bottomNavMax?: number
}

const roleLinks = [
  { href: "/patient", label: "Patient", role: "PATIENT" },
  { href: "/dispatch", label: "Dispatch", role: "DISPATCHER" },
  { href: "/driver", label: "Driver / EMT", role: "EMT" },
  { href: "/hospital", label: "Hospital", role: "HOSPITAL_STAFF" },
  { href: "/admin", label: "Admin", role: "ADMIN" },
] as const

export function AppShell({
  portalLabel,
  portalSubtitle,
  userLabel,
  userRole,
  navItems,
  activeId,
  onSelectNav,
  children,
  sidebarTheme = "dark",
  headerExtra,
  bottomNavMax = 4,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const { resetDemo, trackingPaused, wsState } = useDemo()
  const { user, role, logout } = useAuth()
  const router = useRouter()

  const isDark = sidebarTheme === "dark"
  const bottomItems = navItems.slice(0, bottomNavMax)
  const canonicalRole = role ?? normalizeRole(user?.role)
  const visibleRoleLinks = roleLinks.filter((rl) => rl.role === canonicalRole)
  const displayName =
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") || userLabel
  const displayRole = canonicalRole ?? userRole

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await logout()
      setMobileMenuOpen(false)
      router.replace("/")
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="h-screen flex overflow-hidden bg-surface-app text-navy">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 h-screen sticky top-0 transition-all duration-200 border-r ${
          collapsed ? "w-[76px]" : "w-[252px]"
        } ${
          isDark
            ? "bg-navy text-white border-navy-800"
            : "bg-white text-navy border-border"
        }`}
        aria-label={`${portalLabel} navigation`}
      >
        <div
          className={`h-16 px-4 flex items-center justify-between border-b ${
            isDark ? "border-navy-800" : "border-border"
          }`}
        >
          <Logo
            theme={isDark ? "dark" : "light"}
            subtitle={collapsed ? undefined : portalSubtitle}
            compact={collapsed}
          />
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`h-8 w-8 rounded-control inline-flex items-center justify-center transition-colors ${
              isDark
                ? "text-slate-300 hover:text-white hover:bg-navy-800"
                : "text-ink-muted hover:text-navy hover:bg-surface-app"
            }`}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = item.id === activeId
            const cls = `w-full flex items-center gap-3 px-3 min-h-[44px] rounded-control text-sm font-medium transition-colors ${
              active
                ? isDark
                  ? "bg-white/15 text-white"
                  : "bg-navy text-white"
                : isDark
                  ? "text-slate-300 hover:text-white hover:bg-white/10"
                  : "text-ink-secondary hover:text-navy hover:bg-surface-app"
            }`

            const body = (
              <>
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!collapsed && <span className="flex-1 text-left truncate">{item.label}</span>}
                {!collapsed && item.badge != null && item.badge > 0 && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                      active
                        ? "bg-emergency text-white"
                        : isDark
                          ? "bg-white/15 text-white"
                          : "bg-emergency-50 text-action"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )

            return item.href ? (
              <Link key={item.id} href={item.href} className={cls} title={collapsed ? item.label : undefined}>
                {body}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={cls}
                title={collapsed ? item.label : undefined}
              >
                {body}
              </button>
            )
          })}
        </nav>

        {/* Workspace Footer & Role Jump */}
        <div
          className={`mt-auto p-3 border-t space-y-3 ${
            isDark ? "border-navy-800" : "border-border"
          }`}
        >
          {!collapsed && (
            <>
              <div
                className={`rounded-control px-3 py-2 text-[11px] ${
                  isDark ? "bg-navy-800/80 text-slate-300" : "bg-surface-app text-ink-secondary"
                }`}
              >
                <p className="font-semibold uppercase tracking-wider opacity-80">
                  Workspace
                </p>
                <p className={`font-semibold mt-0.5 ${isDark ? "text-white" : "text-navy"}`}>
                  No region selected
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {visibleRoleLinks.map((rl) => (
                  <Link
                    key={rl.href}
                    href={rl.href}
                    className={`text-[11px] font-medium px-2 py-1 rounded transition-colors ${
                      isDark
                        ? "bg-navy-800 text-slate-300 hover:bg-white/15 hover:text-white"
                        : "bg-surface-app text-ink-secondary hover:bg-navy-50 hover:text-navy"
                    }`}
                  >
                    {rl.label}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className={`text-[11px] font-medium px-2 py-1 rounded transition-colors inline-flex items-center gap-1 disabled:opacity-60 ${
                    isDark
                      ? "bg-navy-800 text-slate-300 hover:bg-white/15 hover:text-white"
                      : "bg-surface-app text-ink-secondary hover:bg-navy-50 hover:text-navy"
                  }`}
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  {loggingOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </>
          )}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  isDark ? "bg-teal text-white" : "bg-navy text-white"
                }`}
              >
                {displayName
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className={`text-xs font-semibold truncate ${isDark ? "text-white" : "text-navy"}`}>
                    {displayName}
                  </p>
                  <p className={`text-[11px] truncate ${isDark ? "text-slate-400" : "text-ink-muted"}`}>
                    {displayRole}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col h-screen min-h-0">
        {/* Top Header */}
        <header className="shrink-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-border px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden h-10 w-10 -ml-1.5 inline-flex items-center justify-center rounded-control text-navy hover:bg-surface-app shrink-0"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="lg:hidden shrink-0">
              <Logo compact />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted hidden sm:block leading-none mb-0.5">
                {portalSubtitle}
              </p>
              <h1 className="text-base sm:text-lg font-bold text-navy truncate leading-tight">
                {portalLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerExtra}
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                trackingPaused
                  ? "bg-warning-50 border-warning-200 text-warning-800"
                  : wsState === "connected"
                    ? "bg-teal-50 border-teal-200 text-teal-700"
                    : "bg-surface-app border-border text-ink-secondary"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  trackingPaused ? "bg-warning" : wsState === "connected" ? "bg-teal" : "bg-slate-400"
                }`}
              />
              {trackingPaused ? "Paused" : wsState === "connected" ? "Live WS" : "Offline"}
            </span>
            <button
              type="button"
              onClick={resetDemo}
              title="Reset demo scenario"
              aria-label="Reset demo scenario"
              className="h-10 w-10 inline-flex items-center justify-center rounded-control border border-border bg-white text-ink-secondary hover:text-navy hover:bg-surface-app"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Sign out"
              aria-label="Sign out"
              className="h-10 px-3 inline-flex items-center justify-center gap-1.5 rounded-control border border-border bg-white text-ink-secondary hover:text-navy hover:bg-surface-app disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline text-xs font-semibold">
                {loggingOut ? "Signing out…" : "Sign out"}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 min-w-0 overflow-y-auto px-4 py-5 lg:px-6 lg:py-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-border pb-safe"
        aria-label={`${portalLabel} bottom navigation`}
      >
        <div className="grid" style={{ gridTemplateColumns: `repeat(${bottomItems.length}, minmax(0, 1fr))` }}>
          {bottomItems.map((item) => {
            const Icon = item.icon
            const active = item.id === activeId
            const cls = `relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] px-1 text-[11px] font-medium transition-colors ${
              active ? "text-navy font-semibold" : "text-ink-muted hover:text-navy"
            }`

            const body = (
              <>
                {active && (
                  <span
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-0.5 bg-action rounded-full"
                    aria-hidden="true"
                  />
                )}
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.badge != null && item.badge > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-action text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full">{item.label}</span>
              </>
            )

            return item.href ? (
              <Link key={item.id} href={item.href} className={cls}>
                {body}
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={cls}
              >
                {body}
              </button>
            )
          })}
        </div>
      </nav>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Portal menu">
          <div
            className="absolute inset-0 bg-navy/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] bg-navy text-white h-full flex flex-col shadow-elevated">
            <div className="h-16 px-4 flex items-center justify-between border-b border-navy-800">
              <Logo theme="dark" subtitle={portalSubtitle} />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="h-10 w-10 rounded-control inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-navy-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              <p className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {portalLabel}
              </p>
              {navItems.map((item) => {
                const Icon = item.icon
                const active = item.id === activeId
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectNav(item.id)
                      setMobileMenuOpen(false)
                    }}
                    className={`w-full flex items-center gap-3 px-3 min-h-[44px] rounded-control text-sm font-medium ${
                      active ? "bg-white/15 text-white" : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    <span className="flex-1 text-left">{item.label}</span>
                  </button>
                )
              })}

              <div className="pt-4 mt-4 border-t border-navy-800">
                <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  My workspace
                </p>
                <div className="grid grid-cols-2 gap-1.5 px-2">
                  {visibleRoleLinks.map((rl) => (
                    <Link
                      key={rl.href}
                      href={rl.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-center text-xs font-semibold py-2 rounded-control bg-navy-800 text-slate-200 hover:bg-white/15"
                    >
                      {rl.label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="text-center text-xs font-semibold py-2 rounded-control bg-navy-800 text-slate-200 hover:bg-white/15 disabled:opacity-60"
                  >
                    {loggingOut ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
