"use client"

import { useState, useEffect } from "react"
import {
  BedDouble,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Minus,
  Plus,
} from "lucide-react"
import { useDemo } from "@/lib/demo-store"
import { LiveHospitalTracking } from "@/components/hospital/LiveHospitalTracking"
import { fetchCurrentUser, type UserProfile } from "@/lib/user-api"
import { AppShell, type ShellNavItem } from "@/components/ui/AppShell"
import { Button } from "@/components/ui/Button"
import { PriorityBadge, stageToBadge, StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { EmptyState } from "@/components/ui/EmptyState"
import { useToast } from "@/components/ui/Toast"

type HospitalTab = "incoming" | "capacity" | "handovers" | "notifications"

export function HospitalPortal() {
  const {
    requests,
    ambulances,
    hospitals,
    handovers,
    notifications,
    acknowledgeIncomingPatient,
    advanceRequestStage,
    completeHandover,
    updateHospitalCapacity,
  } = useDemo()
  const { showToast } = useToast()

  const [tab, setTab] = useState<HospitalTab>("incoming")
  const [activeHospitalId, setActiveHospitalId] = useState(hospitals[0]?.id ?? "")
  const [useLiveApi, setUseLiveApi] = useState(true)
  const [liveHospitalId, setLiveHospitalId] = useState<string | null>(null)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)

  const hospital = hospitals.find((h) => h.id === activeHospitalId) ?? hospitals[0]

  useEffect(() => {
    let cancelled = false
    async function loadProfile() {
      setProfileLoading(true)
      setProfileError(null)
      try {
        const profile = await fetchCurrentUser()
        if (cancelled) return
        setUserProfile(profile)
        if (profile.hospital_id) {
          setLiveHospitalId(profile.hospital_id)
        } else {
          setProfileError("No hospital assignment found for your account.")
        }
      } catch (err) {
        if (cancelled) return
        setProfileError(err instanceof Error ? err.message : "Failed to load user profile")
      } finally {
        if (!cancelled) setProfileLoading(false)
      }
    }
    loadProfile()
    return () => { cancelled = true }
  }, [])

  const incomingPatients = requests.filter(
    (r) =>
      r.receivingHospitalId === hospital.id &&
      ["assigned", "driver_accepted", "enroute_pickup", "arrived_pickup", "patient_onboard", "enroute_hospital", "arrived_hospital"].includes(
        r.stage
      )
  )
  const hospitalNotes = notifications.filter((n) => n.role === "hospital" || n.role === "all")

  const navItems: ShellNavItem[] = [
    { id: "incoming", label: "Incoming", icon: ClipboardCheck, badge: incomingPatients.length },
    { id: "capacity", label: "Bed readiness", icon: BedDouble },
    { id: "handovers", label: "Handovers", icon: FileCheck2 },
    { id: "notifications", label: "Alerts", icon: Bell, badge: hospitalNotes.filter((n) => !n.read).length },
  ]

  const adjustBed = (field: "edAvailable" | "icuAvailable", delta: number) => {
    const nextVal = Math.max(0, hospital[field] + delta)
    updateHospitalCapacity(hospital.id, { [field]: nextVal })
    showToast("Location capacity updated", "success", `${hospital.shortName} readiness saved.`)
  }

  const [isLiveTrackingEnabled, setIsLiveTrackingEnabled] = useState(false)

  return (
    <AppShell
      portalLabel={
        tab === "capacity"
          ? "Bed availability & readiness"
          : tab === "handovers"
            ? "Handover records"
            : tab === "notifications"
              ? "Incoming alerts"
              : "Hospital workspace"
      }
      portalSubtitle={hospital.shortName}
      userLabel="Dr. Sarah Kim"
      userRole="Hospital Staff"
      navItems={navItems}
      activeId={tab}
      onSelectNav={(id) => setTab(id as HospitalTab)}
      sidebarTheme="dark"
      headerExtra={
        <select
          aria-label="Select hospital facility"
          value={activeHospitalId}
          onChange={(e) => setActiveHospitalId(e.target.value)}
          className="hidden sm:block min-h-[38px] px-2.5 rounded-control border border-border bg-white text-xs font-semibold text-navy"
        >
          {hospitals.map((h) => (
            <option key={h.id} value={h.id}>
              {h.shortName}
            </option>
          ))}
        </select>
      }
    >
      {/* INCOMING PATIENTS */}
      {tab === "incoming" && (
        <div className="max-w-5xl mx-auto space-y-5">
          {/* Live API incoming emergencies */}
          <div className="bg-white rounded-card border border-border p-4 shadow-card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-navy">Live backend incoming emergencies</h3>
              <button
                type="button"
                onClick={() => setUseLiveApi(!useLiveApi)}
                className="text-xs text-teal-600 hover:underline"
              >
                {useLiveApi ? "Hide" : "Show"} live API
              </button>
            </div>
            {useLiveApi && (
              <>
                {profileLoading && (
                  <div className="text-xs text-ink-muted p-2">Loading user profile...</div>
                )}
                {profileError && (
                  <div className="text-xs text-action p-2">{profileError}</div>
                )}
                {liveHospitalId && (
                  <LiveHospitalTracking hospitalId={liveHospitalId} />
                )}
                {!profileLoading && !profileError && !liveHospitalId && (
                  <div className="text-xs text-ink-muted p-2">
                    No hospital assignment. Contact your administrator.
                  </div>
                )}
              </>
            )}
          </div>
          {/* Facility Readiness Header Card */}
          <div className="bg-white rounded-card border border-border p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-control bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center shrink-0">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-navy">{hospital.name}</h2>
                  <StatusBadge
                    tone={
                      hospital.diversionStatus === "accepting"
                        ? "available"
                        : hospital.diversionStatus === "limited"
                          ? "limited"
                          : "cancelled"
                    }
                    label={
                      hospital.diversionStatus === "accepting"
                        ? "Accepting"
                        : hospital.diversionStatus === "limited"
                          ? "Limited"
                          : "Diverting"
                    }
                  />
                </div>
                <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                  ED: <strong className="text-navy">{hospital.edAvailable}</strong> available · ICU:{" "}
                  <strong className="text-navy">{hospital.icuAvailable}</strong> available · Updated{" "}
                  {hospital.updatedAt} (Demo)
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setTab("capacity")}>
              Update bed capacity
            </Button>
          </div>

          <AlertBanner
            tone="info"
            title="Handover privacy boundary"
            description="Only essential transfer details required for emergency readiness and handover are shown here."
          />

          {/* Demo (simulated) incoming patients - separate from live backend */}
          <div className="text-xs text-ink-muted mb-3">Demo (simulated) data</div>
          {incomingPatients.length === 0 ? (
            <EmptyState
              title="No incoming patients right now"
              description="Assigned transports heading to this facility will appear automatically."
            />
          ) : (
            <div className="space-y-4">
              {incomingPatients.map((req) => {
                const amb = ambulances.find((a) => a.id === req.assignedAmbulanceId)
                return (
                  <div
                    key={req.id}
                    className="bg-white rounded-card border border-border p-5 shadow-card space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-navy">{req.id}</span>
                          <PriorityBadge priority={req.priority} />
                          <StatusBadge {...stageToBadge(req.stage)} />
                          {req.hospitalAcknowledged && (
                            <StatusBadge tone="available" label="Acknowledged" />
                          )}
                        </div>
                        <h3 className="text-xl font-bold text-navy mt-1.5">
                          {req.stage === "arrived_hospital"
                            ? "Ready for handover"
                            : req.hospitalAcknowledged
                              ? "Care team notified"
                              : "Prepare for arrival"}
                        </h3>
                        <p className="text-sm text-ink-secondary mt-0.5">
                          Reported symptom: <strong className="text-navy">{req.category}</strong> ·{" "}
                          {amb ? `Unit ${amb.callSign} (${amb.driverName})` : "Unit awaiting assignment"}
                        </p>
                      </div>
                      {req.stage === "enroute_hospital" && (
                        <div className="sm:text-right shrink-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            Demo ETA
                          </p>
                          <p className="text-2xl font-bold text-navy tabular-nums">
                            {req.etaHospitalMin ?? 8} min
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2.5 pt-3 border-t border-border">
                      {!req.hospitalAcknowledged && (
                        <Button
                          variant="primary"
                          onClick={() => {
                            acknowledgeIncomingPatient(req.id)
                            showToast("Patient acknowledged", "success", `Care team preparing for ${req.id}.`)
                          }}
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Acknowledge patient
                        </Button>
                      )}
                      {req.hospitalAcknowledged && req.stage !== "arrived_hospital" && (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            advanceRequestStage(req.id, "arrived_hospital", "hospital")
                            showToast("Ambulance arrival confirmed", "info", `${req.id} ready for handover.`)
                          }}
                        >
                          Confirm ambulance arrival
                        </Button>
                      )}
                      {req.stage === "arrived_hospital" && (
                        <Button
                          variant="teal"
                          onClick={() => {
                            completeHandover(req.id)
                            showToast("Handover completed", "success", `${req.id} is now closed.`)
                          }}
                        >
                          <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                          Complete handover
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* BED AVAILABILITY & READINESS */}
      {tab === "capacity" && (
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-5">
            <div>
              <h2 className="text-lg font-bold text-navy">{hospital.name}</h2>
              <p className="text-xs text-ink-secondary">
                Update emergency department availability and diversion status (Demo data).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { key: "edAvailable" as const, label: "ED beds available", value: hospital.edAvailable },
                { key: "icuAvailable" as const, label: "ICU beds available", value: hospital.icuAvailable },
              ].map((item) => (
                <div
                  key={item.key}
                  className="rounded-card border border-border bg-surface-app p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-ink-secondary">{item.label}</p>
                    <p className="text-3xl font-bold text-navy tabular-nums mt-1">{item.value}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => adjustBed(item.key, -1)}
                      aria-label={`Decrease ${item.label}`}
                      className="h-11 w-11 rounded-control border border-border-strong bg-white text-navy hover:bg-surface-app inline-flex items-center justify-center"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustBed(item.key, 1)}
                      aria-label={`Increase ${item.label}`}
                      className="h-11 w-11 rounded-control border border-border-strong bg-white text-navy hover:bg-surface-app inline-flex items-center justify-center"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <p className="text-sm font-semibold text-navy mb-2">Diversion status</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(["accepting", "limited", "diverting"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => {
                      updateHospitalCapacity(hospital.id, { diversionStatus: status })
                      showToast("Status updated", "success", `${hospital.shortName} set to ${status}.`)
                    }}
                    className={`min-h-[48px] px-4 rounded-control border text-sm font-semibold capitalize transition-colors ${
                      hospital.diversionStatus === status
                        ? status === "accepting"
                          ? "bg-teal text-white border-teal"
                          : status === "limited"
                            ? "bg-warning text-white border-warning"
                            : "bg-action text-white border-action"
                        : "bg-white text-navy border-border-strong hover:bg-surface-app"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* HANDOVER RECORDS */}
      {tab === "handovers" && (
        <div className="max-w-5xl mx-auto bg-white rounded-card border border-border shadow-card overflow-hidden">
          <div className="p-4 border-b border-border">
            <h2 className="text-base font-bold text-navy">Completed handover records</h2>
            <p className="text-xs text-ink-secondary">Audit trail of patient arrivals and care handovers.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead className="bg-surface-app text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-b border-border">
                <tr>
                  <th className="px-4 py-3">Handover</th>
                  <th className="px-4 py-3">Request</th>
                  <th className="px-4 py-3">Unit / Crew</th>
                  <th className="px-4 py-3">Hospital</th>
                  <th className="px-4 py-3">Receiving team</th>
                  <th className="px-4 py-3">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {handovers.map((h) => (
                  <tr key={h.id} className="hover:bg-surface-app/60">
                    <td className="px-4 py-3.5 font-mono text-xs font-bold text-navy">{h.id}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-navy">{h.requestId}</td>
                    <td className="px-4 py-3.5 text-xs text-navy">
                      {h.ambulanceCallSign} · {h.driverName}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{h.hospitalName}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{h.receivingTeam}</td>
                    <td className="px-4 py-3.5 text-xs text-ink-muted tabular-nums">{h.completedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ALERTS */}
      {tab === "notifications" && (
        <div className="max-w-3xl mx-auto bg-white rounded-card border border-border divide-y divide-border shadow-card">
          {hospitalNotes.map((n) => (
            <div key={n.id} className="p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-navy">{n.title}</p>
                <p className="text-xs text-ink-secondary mt-0.5">{n.message}</p>
              </div>
              <span className="text-xs text-ink-muted tabular-nums shrink-0">{n.time}</span>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  )
}
