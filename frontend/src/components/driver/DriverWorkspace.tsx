"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  Ambulance,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  MapPin,
  Navigation,
  Power,
  ShieldAlert,
} from "lucide-react"
import { useDemo } from "@/lib/demo-store"
import { LiveDriverWorkspace } from "./LiveDriverWorkspace"
import type { DemoJourneyStage } from "@/lib/mock-data"
import { AppShell, type ShellNavItem } from "@/components/ui/AppShell"
import { Button } from "@/components/ui/Button"
import { PriorityBadge, stageToBadge, StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import PuneRequestMapDynamic from "@/components/ui/PuneRequestMapDynamic"
import { JourneyTimeline } from "@/components/ui/JourneyTimeline"
import { EmptyState } from "@/components/ui/EmptyState"
import { useToast } from "@/components/ui/Toast"

type DriverTab = "assignment" | "tracking" | "history" | "live"

export function DriverWorkspace() {
  const {
    requests,
    ambulances,
    hospitals,
    handovers,
    driverId,
    driverAvailable,
    trackingPaused,
    lastSyncedAt,
    toggleDriverAvailability,
    driverAcceptAssignment,
    driverDeclineAssignment,
    advanceRequestStage,
  } = useDemo()
  const { showToast } = useToast()

  const [tab, setTab] = useState<DriverTab>("live")

  const driverUnit = ambulances.find((a) => a.id === driverId) ?? ambulances[0]
  const activeAssignment = useMemo(
    () =>
      requests.find(
        (r) =>
          r.assignedAmbulanceId === driverUnit?.id &&
          r.stage !== "handover_completed" &&
          r.stage !== "cancelled"
      ) ?? null,
    [requests, driverUnit]
  )
  const receivingHospital = hospitals.find((h) => h.id === activeAssignment?.receivingHospitalId)

  const navItems: ShellNavItem[] = [
    { id: "live", label: "Live (M3)", icon: Navigation },
    { id: "assignment", label: "Assignment", icon: ClipboardCheck, badge: activeAssignment ? 1 : 0 },
    { id: "tracking", label: "Route map", icon: Navigation },
    { id: "history", label: "History", icon: History },
  ]

  const nextAction: { label: string; next: DemoJourneyStage } | null = (() => {
    if (!activeAssignment) return null
    switch (activeAssignment.stage) {
      case "enroute_pickup":
        return { label: "Mark arrived at pickup", next: "arrived_pickup" }
      case "arrived_pickup":
        return { label: "Confirm patient onboard", next: "patient_onboard" }
      case "patient_onboard":
        return { label: "Depart for hospital", next: "enroute_hospital" }
      case "enroute_hospital":
        return { label: "Confirm arrival at hospital", next: "arrived_hospital" }
      default:
        return null
    }
  })()

  const assignedAmbulance = activeAssignment?.assignedAmbulanceId
    ? ambulances.find((a) => a.id === activeAssignment.assignedAmbulanceId)
    : driverUnit

  return (
    <AppShell
      portalLabel={
        tab === "tracking"
          ? "Simulated navigation"
          : tab === "history"
            ? "Journey history"
            : "Driver workspace"
      }
      portalSubtitle={`Unit ${assignedAmbulance?.callSign ?? driverUnit?.callSign ?? ""} · ${assignedAmbulance?.shortType ?? driverUnit?.shortType ?? ""}`}
      userLabel={assignedAmbulance?.driverName ?? driverUnit?.driverName ?? "Jordan Lee"}
      userRole="Ambulance driver"
      navItems={navItems}
      activeId={tab}
      onSelectNav={(id) => setTab(id as DriverTab)}
      sidebarTheme="dark"
      headerExtra={
        <button
          type="button"
          onClick={() => {
            toggleDriverAvailability()
            showToast(
              driverAvailable ? "Unit set to offline" : "Unit set to on duty",
              driverAvailable ? "warning" : "success"
            )
          }}
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full text-xs font-semibold border transition-colors active:scale-[0.97] transition-transform ${
            driverAvailable
              ? "bg-teal-50 border-teal-200 text-teal-700"
              : "bg-slate-100 border-slate-300 text-slate-700"
          }`}
        >
          <Power className="h-3.5 w-3.5" aria-hidden="true" />
          {driverAvailable ? "On duty" : "Offline"}
        </button>
      }
    >
      {tab === "live" && (
    <div className="max-w-5xl mx-auto">
      <LiveDriverWorkspace />
    </div>
  )}

  {tab === "assignment" && (
        <div className="max-w-4xl mx-auto space-y-5">
          <AlertBanner
            tone="warning"
            title="Safety reminder"
            description="Only review or update assignments while safely parked. One current step is shown at a time."
          />

          {/* Live backend assignment (real API, not demo-store) */}
          <section className="bg-white rounded-card border border-border shadow-card overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-navy">Live backend assignment</h2>
                <p className="text-xs text-ink-muted">
                  Real assignments, accept/decline and journey status via backend APIs.
                </p>
              </div>
            </div>
            <div className="p-4">
              <LiveDriverWorkspace />
            </div>
          </section>

          {/* Availability & Unit Card */}
          <div className="bg-white rounded-card border border-border p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-control bg-navy text-white flex items-center justify-center shrink-0">
                <Ambulance className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-navy">{driverUnit?.callSign}</h2>
                  <StatusBadge
                    tone={driverAvailable ? "available" : "offline"}
                    label={driverAvailable ? "On duty" : "Offline"}
                  />
                </div>
                <p className="text-xs text-ink-secondary">
                  {driverUnit?.type} · {driverUnit?.crewCount}-person crew · {driverUnit?.registration}
                </p>
              </div>
            </div>
            <Button
              variant={driverAvailable ? "secondary" : "teal"}
              size="sm"
              onClick={toggleDriverAvailability}
            >
              {driverAvailable ? "Go offline" : "Go on duty"}
            </Button>
          </div>

          {!activeAssignment ? (
            <EmptyState
              title={driverAvailable ? "No active assignment" : "You are currently offline"}
              description={
                driverAvailable
                  ? "Ready for dispatch. Assign a request from the Dispatcher Console to see it arrive here."
                  : "Toggle availability to On duty to receive new emergency assignments."
              }
              action={
                <Link
                  href="/dispatch"
                  className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-control bg-navy text-white text-xs font-semibold"
                >
                  Open Dispatcher Console
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 bg-white rounded-card border border-border p-5 shadow-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-bold text-ink-muted">
                      REQUEST {activeAssignment.id}
                    </p>
                    <h3 className="text-xl font-bold text-navy mt-0.5">
                      {activeAssignment.stage === "assigned"
                        ? "New assignment"
                        : activeAssignment.category}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={activeAssignment.priority} />
                    <StatusBadge {...stageToBadge(activeAssignment.stage)} />
                  </div>
                </div>

                <div className="rounded-card border border-border bg-surface-app p-4 space-y-3 text-sm">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Reported situation (not a diagnosis)
                    </p>
                    <p className="font-semibold text-navy mt-0.5">{activeAssignment.category}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        Pickup
                      </p>
                      <p className="font-semibold text-navy mt-0.5 flex items-start gap-1">
                        <MapPin className="h-4 w-4 text-action shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{activeAssignment.address}</span>
                      </p>
                      {activeAssignment.landmark && (
                        <p className="text-xs text-ink-secondary ml-5">
                          {activeAssignment.landmark}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        Destination hospital
                      </p>
                      <p className="font-semibold text-navy mt-0.5">
                        {receivingHospital?.name ?? "—"}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {receivingHospital?.department ?? "Emergency department"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Single clear current step CTA */}
                {activeAssignment.stage === "assigned" && (
                  <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={() => {
                        driverDeclineAssignment(activeAssignment.id)
                        showToast("Returned to dispatch", "warning", "Request sent back for review.")
                      }}
                    >
                      Unable to accept
                    </Button>
                    <Button
                      variant="teal"
                      size="lg"
                      fullWidth
                      onClick={() => {
                        driverAcceptAssignment(activeAssignment.id)
                        showToast("Assignment accepted", "success", "Live tracking enabled for patient.")
                      }}
                    >
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                      Accept assignment
                    </Button>
                  </div>
                )}

                {nextAction && (
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={() => {
                      advanceRequestStage(activeAssignment.id, nextAction.next, "driver")
                      showToast("Journey updated", "success", nextAction.label)
                    }}
                  >
                    {nextAction.label}
                  </Button>
                )}

                {activeAssignment.stage === "arrived_hospital" && (
                  <AlertBanner
                    tone="success"
                    title="Waiting for hospital handover"
                    description="You have arrived at the emergency bay. Open the Hospital portal to complete handover."
                    action={
                      <Link
                        href="/hospital"
                        className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-control bg-navy text-white text-xs font-semibold"
                      >
                        Open Hospital portal
                      </Link>
                    }
                  />
                )}
              </div>

              <div className="lg:col-span-5 bg-white rounded-card border border-border p-5 shadow-card">
                <h3 className="text-sm font-bold text-navy mb-3">Journey status</h3>
                <JourneyTimeline currentStage={activeAssignment.stage} compact />
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "tracking" && (
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="text-[11px] text-ink-muted bg-surface-app border border-border rounded px-3 py-2">
            Demo data only — not connected to backend live assignments.
          </div>
          {activeAssignment && (
            <div className="h-[460px] lg:h-[540px] min-h-[340px] rounded-control overflow-hidden">
              <PuneRequestMapDynamic
                mode="tracking"
                pickupLocation={null}
                ambulanceLocation={null}
                hospitalLocation={null}
                routePoints={[]}
                height={460}
              />
            </div>
          )}
          {!activeAssignment && (
            <div className="h-[460px] lg:h-[540px] min-h-[340px] flex items-center justify-center bg-[#E9F0F4] rounded-card">
              <p className="text-sm text-ink-muted">No active assignment.</p>
            </div>
          )}
          <div className="bg-white rounded-card border border-border p-4 shadow-card flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-ink-secondary">
              <ShieldAlert className="h-4 w-4 text-warning" aria-hidden="true" />
              Simulated route view · Do not interact while driving.
            </div>
            {nextAction && activeAssignment && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => advanceRequestStage(activeAssignment.id, nextAction.next, "driver")}
              >
                {nextAction.label}
              </Button>
            )}
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="max-w-4xl mx-auto space-y-3">
          <div className="text-[11px] text-ink-muted bg-surface-app border border-border rounded px-3 py-2">
            Demo data only — not connected to backend live assignments.
          </div>
          <div className="bg-white rounded-card border border-border shadow-card overflow-hidden">
          <div className="p-4 border-b border-border">
            <h2 className="text-base font-bold text-navy">Completed journeys</h2>
            <p className="text-xs text-ink-secondary">Recent handovers recorded.</p>
          </div>
          <div className="divide-y divide-border">
            {handovers.map((h) => (
              <div key={h.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-navy">{h.requestId}</span>
                    <PriorityBadge priority={h.priority} />
                    <StatusBadge tone="completed" label="Handover complete" />
                  </div>
                  <p className="text-sm font-semibold text-navy mt-1">
                    {h.category} → {h.hospitalName}
                  </p>
                  <p className="text-xs text-ink-secondary mt-0.5 flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Unit {h.ambulanceCallSign} · Completed {h.completedAt}
                  </p>
                </div>
                <span className="text-xs text-ink-muted">{h.receivingTeam}</span>
              </div>
            ))}
          </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
