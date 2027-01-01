"use client"

import { useState } from "react"
import {
  Ambulance,
  BarChart3,
  Building2,
  FileText,
  LayoutDashboard,
  RotateCcw,
  Settings,
  Users,
} from "lucide-react"
import { useDemo } from "@/lib/demo-store"
import { apiFetch } from "@/lib/api"
import { useEffect } from "react"
import { AppShell, type ShellNavItem } from "@/components/ui/AppShell"
import { Button } from "@/components/ui/Button"
import { StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { useToast } from "@/components/ui/Toast"

type AdminTab = "overview" | "users" | "fleet" | "hospitals" | "audit" | "settings"

export function AdminConsole() {
  const {
    requests,
    ambulances,
    hospitals,
    users,
    auditLogs,
    handovers,
    toggleUserStatus,
    updateAmbulanceStatus,
    resetDemo,
  } = useDemo()
  const { showToast } = useToast()

  const [tab, setTab] = useState<AdminTab>("overview")
  const [roleFilter, setRoleFilter] = useState("All")
  const [pendingRequests, setPendingRequests] = useState<
    { id: string; email: string; role: string; first_name: string | null; last_name: string | null; hospital_id: string | null; created_at: string | null }[]
  >([])
  const [approvalError, setApprovalError] = useState<string | null>(null)

  const loadPending = async () => {
    try {
      const data = await apiFetch<
        { id: string; email: string; role: string; first_name: string | null; last_name: string | null; hospital_id: string | null; created_at: string | null }[]
      >("/api/v1/admin/users/approval-requests")
      setPendingRequests(data)
      setApprovalError(null)
    } catch (e) {
      setApprovalError(e instanceof Error ? e.message : "Failed to load approval requests")
    }
  }

  useEffect(() => {
    if (tab === "users") {
      loadPending()
    }
  }, [tab])

  const handleApprove = async (id: string) => {
    try {
      await apiFetch(`/api/v1/admin/users/${id}/approve`, { method: "POST" })
      await loadPending()
      showToast("Staff account approved")
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Approve failed", "error")
    }
  }

  const handleReject = async (id: string) => {
    try {
      await apiFetch(`/api/v1/admin/users/${id}/reject`, { method: "POST" })
      await loadPending()
      showToast("Staff account rejected")
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Reject failed", "error")
    }
  }

  const navItems: ShellNavItem[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "users", label: "Users & roles", icon: Users },
    { id: "fleet", label: "Ambulances", icon: Ambulance },
    { id: "hospitals", label: "Hospitals", icon: Building2 },
    { id: "audit", label: "Audit logs", icon: FileText },
    { id: "settings", label: "Settings", icon: Settings },
  ]

  const filteredUsers =
    roleFilter === "All" ? users : users.filter((u) => u.role === roleFilter)

  return (
    <AppShell
      portalLabel={
        tab === "users"
          ? "User & role management"
          : tab === "fleet"
            ? "Ambulance & crew management"
            : tab === "hospitals"
              ? "Hospital management"
              : tab === "audit"
                ? "Audit logs"
                : tab === "settings"
                  ? "Operational settings"
                  : "System overview"
      }
      portalSubtitle="Super Admin Console"
      userLabel="Daniel Park"
      userRole="Super Admin"
      navItems={navItems}
      activeId={tab}
      onSelectNav={(id) => setTab(id as AdminTab)}
      sidebarTheme="dark"
    >
      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          <AlertBanner
            tone="info"
            title="Illustrative demo metrics"
            description="Operational counts below reflect the live local simulation state rather than production telemetry."
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total requests", value: requests.length, sub: "In demo queue" },
              {
                label: "Active fleet",
                value: `${ambulances.filter((a) => a.status !== "offline").length} / ${ambulances.length}`,
                sub: "Units on duty",
              },
              {
                label: "Accepting hospitals",
                value: `${hospitals.filter((h) => h.diversionStatus !== "diverting").length} / ${hospitals.length}`,
                sub: "Open facilities",
              },
              { label: "Recorded handovers", value: handovers.length, sub: "Audit verified" },
            ].map((k) => (
              <div key={k.label} className="bg-white rounded-card border border-border p-5 shadow-card">
                <p className="text-xs font-medium text-ink-secondary">{k.label}</p>
                <p className="text-3xl font-bold text-navy tabular-nums mt-1">{k.value}</p>
                <p className="text-[11px] text-ink-muted mt-0.5">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Simple bar chart visualization — no fake telemetry */}
            <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-navy flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-teal" aria-hidden="true" />
                  Fleet status distribution
                </h2>
                <span className="text-[11px] font-semibold text-ink-muted">Demo</span>
              </div>
              <div className="space-y-3">
                {[
                  {
                    label: "Available",
                    count: ambulances.filter((a) => a.status === "available").length,
                    cls: "bg-teal",
                  },
                  {
                    label: "Assigned / En route",
                    count: ambulances.filter((a) => a.status === "assigned" || a.status === "enroute").length,
                    cls: "bg-info",
                  },
                  {
                    label: "Transporting",
                    count: ambulances.filter((a) => a.status === "transporting").length,
                    cls: "bg-action",
                  },
                  {
                    label: "Offline / Maintenance",
                    count: ambulances.filter((a) => a.status === "offline" || a.status === "maintenance").length,
                    cls: "bg-slate-400",
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-navy">{row.label}</span>
                      <span className="font-semibold text-ink-secondary tabular-nums">{row.count}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.cls}`}
                        style={{ width: `${Math.max(4, (row.count / Math.max(1, ambulances.length)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Latest Audit Entries */}
            <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-navy">Recent audit logs</h2>
                <button
                  type="button"
                  onClick={() => setTab("audit")}
                  className="text-xs font-semibold text-info-700 hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="divide-y divide-border">
                {auditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-navy truncate">{log.action}</p>
                      <p className="text-ink-secondary truncate">
                        {log.actor} · {log.target}
                      </p>
                    </div>
                    <span className="text-ink-muted tabular-nums shrink-0">{log.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* USERS & ROLES */}
      {tab === "users" && (
        <div className="space-y-4">
          <div className="bg-white rounded-card border border-border shadow-card overflow-hidden">
            <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-navy">Staff Approval Requests ({pendingRequests.length})</h2>
              <Button variant="secondary" size="sm" onClick={loadPending}>Refresh</Button>
            </div>
            {approvalError && (
              <div className="p-4 text-sm text-red-600">{approvalError}</div>
            )}
            {pendingRequests.length === 0 ? (
              <div className="p-4 text-sm text-ink-secondary">No pending staff approval requests.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[680px]">
                  <thead className="bg-surface-app text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-b border-border">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Requested Role</th>
                      <th className="px-4 py-3">Hospital/Facility</th>
                      <th className="px-4 py-3">Registration Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pendingRequests.map((u) => (
                      <tr key={u.id} className="hover:bg-surface-app/60">
                        <td className="px-4 py-3.5 font-semibold text-navy">
                          {[u.first_name, u.last_name].filter(Boolean).join(" ") || "—"}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-ink-secondary">{u.email}</td>
                        <td className="px-4 py-3.5 text-xs font-medium text-navy">{u.role}</td>
                        <td className="px-4 py-3.5 text-xs text-ink-secondary">{u.hospital_id ?? "—"}</td>
                        <td className="px-4 py-3.5 text-xs text-ink-secondary">{u.created_at ?? "—"}</td>
                        <td className="px-4 py-3.5">
                          <StatusBadge tone="available" label="Pending" />
                        </td>
                        <td className="px-4 py-3.5 text-right space-x-2">
                          <Button variant="teal" size="sm" onClick={() => handleApprove(u.id)}>
                            Approve
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => handleReject(u.id)}>
                            Reject
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-card border border-border shadow-card overflow-hidden">
            <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-navy">Directory ({filteredUsers.length})</h2>
            <div className="flex flex-wrap gap-1.5">
              {["All", "Patient", "Dispatcher", "Driver / EMT", "Hospital Staff", "Super Admin"].map(
                (r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold border ${
                      roleFilter === r
                        ? "bg-navy text-white border-navy"
                        : "bg-white text-ink-secondary border-border"
                    }`}
                  >
                    {r}
                  </button>
                )
              )}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead className="bg-surface-app text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-b border-border">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Unit / Facility</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-app/60">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-navy">{u.name}</p>
                      <p className="text-xs text-ink-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-navy">{u.role}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{u.unitOrFacility}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        tone={u.status === "Active" ? "available" : "offline"}
                        label={u.status}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          toggleUserStatus(u.id)
                          showToast("Account updated", "info", `${u.name} status toggled.`)
                        }}
                      >
                        {u.status === "Active" ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}

      {/* FLEET MANAGEMENT */}
      {tab === "fleet" && (
        <div className="bg-white rounded-card border border-border shadow-card overflow-hidden">
          <div className="p-4 border-b border-border">
            <h2 className="text-base font-bold text-navy">Ambulance fleet ({ambulances.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead className="bg-surface-app text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-b border-border">
                <tr>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Assigned crew</th>
                  <th className="px-4 py-3">Capabilities</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Duty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ambulances.map((a) => (
                  <tr key={a.id} className="hover:bg-surface-app/60">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-navy">{a.callSign}</p>
                      <p className="font-mono text-xs text-ink-muted">{a.registration}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-navy">{a.type}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{a.driverName}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">
                      {a.capabilities.slice(0, 3).join(" · ")}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        tone={
                          a.status === "available"
                            ? "available"
                            : a.status === "offline" || a.status === "maintenance"
                              ? "offline"
                              : "enroute"
                        }
                        label={a.status}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          updateAmbulanceStatus(a.id, a.status === "offline" ? "available" : "offline")
                        }
                      >
                        {a.status === "offline" ? "Set available" : "Set offline"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* HOSPITALS */}
      {tab === "hospitals" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {hospitals.map((h) => (
            <div key={h.id} className="bg-white rounded-card border border-border p-5 shadow-card space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-navy">{h.name}</h3>
                  <p className="text-xs text-ink-secondary">
                    {h.district} · Trauma Level {h.traumaLevel} · {h.contactPhone}
                  </p>
                </div>
                <StatusBadge
                  tone={
                    h.diversionStatus === "accepting"
                      ? "available"
                      : h.diversionStatus === "limited"
                        ? "limited"
                        : "cancelled"
                  }
                  label={h.diversionStatus}
                />
              </div>
              <p className="text-xs text-ink-secondary tabular-nums">
                Total beds: {h.totalBeds} · Occupied: {h.occupiedBeds} · ED open: {h.edAvailable} · ICU open: {h.icuAvailable}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* AUDIT LOGS */}
      {tab === "audit" && (
        <div className="bg-white rounded-card border border-border shadow-card overflow-hidden">
          <div className="p-4 border-b border-border">
            <h2 className="text-base font-bold text-navy">Audit logs</h2>
            <p className="text-xs text-ink-secondary">Chronological record of actions across demo workspaces.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead className="bg-surface-app text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-b border-border">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-app/60">
                    <td className="px-4 py-3.5 font-mono text-xs text-ink-muted tabular-nums">
                      {log.timestamp}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-semibold text-navy">{log.actor}</span>
                      <span className="block text-ink-muted">{log.role}</span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-navy">{log.action}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{log.target}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        tone={
                          log.outcome === "Recorded"
                            ? "available"
                            : log.outcome === "Warning"
                              ? "limited"
                              : "cancelled"
                        }
                        label={log.outcome}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab === "settings" && (
        <div className="max-w-3xl space-y-4">
          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-4">
            <h2 className="text-base font-bold text-navy">Operational configuration (Demo)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-control border border-border bg-surface-app p-3.5">
                <p className="text-xs text-ink-muted">API Base URL</p>
                <p className="font-mono text-xs font-semibold text-navy mt-1 break-all">
                  {process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}
                </p>
              </div>
              <div className="rounded-control border border-border bg-surface-app p-3.5">
                <p className="text-xs text-ink-muted">WebSocket Endpoint</p>
                <p className="font-mono text-xs font-semibold text-navy mt-1 break-all">
                  /ws?topic=ambulances
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-navy">Reset prototype state</p>
                <p className="text-xs text-ink-secondary">
Clears local workspace state. No demo data is restored.
                </p>
              </div>
              <Button
                variant="danger-outline"
                size="sm"
                onClick={() => {
                  resetDemo()
                  showToast("Demo reset", "success", "All workspaces restored to initial state.")
                }}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset workspace
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
