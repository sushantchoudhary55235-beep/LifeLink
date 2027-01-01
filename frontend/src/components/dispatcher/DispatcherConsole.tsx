"use client"



import { useMemo, useState } from "react"

import Link from "next/link"

import {

  Activity,

  AlertCircle,

  Ambulance,

  ArrowLeft,

  ArrowRight,

  Building2,

  CheckCircle2,

  Clock,

  LayoutDashboard,

  ListChecks,

  Map as MapIcon,

  MapPin,

  Radio,

  ShieldCheck,

  Users,

} from "lucide-react"

import { useDemo } from "@/lib/demo-store"
import { LiveDispatcherTracking } from "./LiveDispatcherTracking"

import { LiveDispatchWorkflow } from "./LiveDispatchWorkflow"

import type { DemoAmbulance, DemoEmergencyRequest, DemoPriority } from "@/lib/mock-data"

import { AppShell, type ShellNavItem } from "@/components/ui/AppShell"

import { Button } from "@/components/ui/Button"

import { PriorityBadge, stageToBadge, StatusBadge } from "@/components/ui/Badge"

import { AlertBanner } from "@/components/ui/AlertBanner"

import PuneRequestMapDynamic from "@/components/ui/PuneRequestMapDynamic"

import { JourneyTimeline } from "@/components/ui/JourneyTimeline"

import { Modal } from "@/components/ui/Modal"

import { EmptyState } from "@/components/ui/EmptyState"

import { useToast } from "@/components/ui/Toast"



type DispatchView =

  | "overview"

  | "queue"

  | "map"

  | "active"

  | "hospitals"

  | "activity"

  | "review"

  | "live"



export function DispatcherConsole() {

  const {

    requests,

    ambulances,

    hospitals,

    notifications,

    auditLogs,

    trackingPaused,

    lastSyncedAt,

    assignAmbulance,

    advanceRequestStage,

  } = useDemo()

  const { showToast } = useToast()



  const [view, setView] = useState<DispatchView>("live")

  const [priorityFilter, setPriorityFilter] = useState<"all" | DemoPriority>("all")

  const [selectedRequestId, setSelectedRequestId] = useState<string>("")

  const [pendingAssign, setPendingAssign] = useState<{

    request: DemoEmergencyRequest

    ambulance: DemoAmbulance

  } | null>(null)

  const [selectedHospitalId, setSelectedHospitalId] = useState<string>("")



  const pendingRequests = useMemo(

    () => requests.filter((r) => r.stage === "received" || r.stage === "reviewing"),

    [requests]

  )

  const activeDispatches = useMemo(

    () =>

      requests.filter((r) =>

        [

          "assigned",

          "driver_accepted",

          "enroute_pickup",

          "arrived_pickup",

          "patient_onboard",

          "enroute_hospital",

          "arrived_hospital",

        ].includes(r.stage)

      ),

    [requests]

  )

  const availableAmbulances = useMemo(

    () => ambulances.filter((a) => a.status === "available"),

    [ambulances]

  )

  const criticalCount = pendingRequests.filter((r) => r.priority === "critical").length

  const acceptingHospitals = hospitals.filter((h) => h.diversionStatus !== "diverting").length



  const filteredQueue = useMemo(() => {

    const base = requests.filter((r) => r.stage !== "handover_completed" && r.stage !== "cancelled")

    if (priorityFilter === "all") return base

    return base.filter((r) => r.priority === priorityFilter)

  }, [requests, priorityFilter])



  const selectedRequest = useMemo(

    () => requests.find((r) => r.id === selectedRequestId) ?? pendingRequests[0] ?? requests[0],

    [requests, selectedRequestId, pendingRequests]

  )



  // Recommended units sorted by ALS preference & pickup ETA

  const eligibleUnits = useMemo(() => {

    return [...ambulances]

      .filter((a) => a.status === "available")

      .sort((a, b) => {

        const aAls = a.shortType === "ALS" ? 0 : 1

        const bAls = b.shortType === "ALS" ? 0 : 1

        if (selectedRequest?.priority === "critical" && aAls !== bAls) return aAls - bAls

        return (a.etaToPickupMin ?? 20) - (b.etaToPickupMin ?? 20)

      })

  }, [ambulances, selectedRequest])



  const navItems: ShellNavItem[] = [

    { id: "live", label: "Live dispatch (M2)", icon: Radio },

    { id: "overview", label: "Overview", icon: LayoutDashboard },

    { id: "queue", label: "Emergency queue", icon: ListChecks, badge: pendingRequests.length },

    { id: "map", label: "Operational map", icon: MapIcon },

    { id: "active", label: "Active dispatches", icon: Radio, badge: activeDispatches.length },

    { id: "hospitals", label: "Hospital readiness", icon: Building2 },

    { id: "activity", label: "Alerts & activity", icon: Activity },

  ]



  const openReview = (req: DemoEmergencyRequest) => {

    setSelectedRequestId(req.id)

    setSelectedHospitalId(req.receivingHospitalId ?? "")

    setView("review")

  }



  const handleConfirmAssign = () => {

    if (!pendingAssign) return

    assignAmbulance(pendingAssign.request.id, pendingAssign.ambulance.id, selectedHospitalId)

    showToast(

      `${pendingAssign.ambulance.callSign} assigned to ${pendingAssign.request.id}`,

      "success",

      "Awaiting driver acknowledgement."

    )

    setSelectedRequestId(pendingAssign.request.id)

    setPendingAssign(null)

    setView("review")

  }



  const kpis = [

    {

      label: "Pending requests",

      value: String(pendingRequests.length).padStart(2, "0"),

      sub: `${pendingRequests.filter((r) => r.stage === "received").length} new awaiting review`,

      accent: "text-navy",

    },

    {

      label: "Available units",

      value: String(availableAmbulances.length).padStart(2, "0"),

      sub: `${availableAmbulances.filter((a) => a.shortType === "ALS").length} ALS capable`,

      accent: "text-teal-700",

    },

    {

      label: "Active dispatches",

      value: String(activeDispatches.length).padStart(2, "0"),

      sub: `${activeDispatches.filter((r) => r.stage === "enroute_hospital").length} transporting`,

      accent: "text-info-700",

    },

    {

      label: "Critical requests",

      value: String(criticalCount).padStart(2, "0"),

      sub: criticalCount > 0 ? "Requires review" : "All assigned",

      accent: criticalCount > 0 ? "text-action" : "text-teal-700",

    },

    {

      label: "Hospital readiness",

      value: `${String(acceptingHospitals).padStart(2, "0")} / ${String(hospitals.length).padStart(2, "0")}`,

      sub: "Receiving patients",

      accent: "text-navy",

    },

  ]



  return (

    <AppShell

      portalLabel={

        view === "review"

          ? `Review ${selectedRequest?.id ?? "request"}`

          : view === "queue"

            ? "Emergency queue"

            : view === "map"

              ? "Operational map"

              : view === "active"

                ? "Active dispatches"

                : view === "hospitals"

                  ? "Hospital readiness"

                  : view === "activity"

                    ? "Alerts & activity"

                    : "Emergency operations"

      }

      portalSubtitle="Care Operations / Dispatch"

      userLabel="Maya Kapoor"

      userRole="Dispatcher · On duty"

      navItems={navItems}

      activeId={view === "review" ? "queue" : view}

      onSelectNav={(id) => setView(id as DispatchView)}

      sidebarTheme="dark"

    >

      {/* OVERVIEW VIEW (Matches Figma Sheet 2: Emergency Operations) */}

            {view === "overview" && (
        <div className="space-y-5">
          {/* Live backend dispatch (real API, not demo-store) */}
          <section className="bg-white rounded-card border border-border shadow-card overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-navy">Live backend dispatch</h2>
                <p className="text-xs text-ink-muted">
                  Real emergency requests, recommendations and assignment via backend APIs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView("live")}
                className="text-xs font-semibold text-info-700 hover:underline"
              >
                Expand
              </button>
            </div>
            <div className="p-4">
              <LiveDispatchWorkflow />
            </div>
          </section>
          {/* KPI Strip */}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">

            {kpis.map((k) => (

              <div

                key={k.label}

                className="bg-white rounded-card border border-border p-4 shadow-card"

              >

                <p className="text-xs font-medium text-ink-secondary">{k.label}</p>

                <p className={`text-2xl sm:text-[28px] font-bold tabular-nums mt-1 ${k.accent}`}>

                  {k.value}

                </p>

                <p className="text-[11px] text-ink-muted mt-0.5">{k.sub}</p>

              </div>

            ))}

          </div>



          {/* 3-Column Operational Workspace */}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">

            {/* Left: Emergency Request Queue */}

            <section className="xl:col-span-4 bg-white rounded-card border border-border shadow-card overflow-hidden">

              <div className="p-4 border-b border-border flex items-center justify-between gap-2">

                <div>

                  <h2 className="text-sm font-bold text-navy">Emergency request queue</h2>

                  <p className="text-xs text-ink-muted">{filteredQueue.length} active items</p>

                </div>

                <button

                  type="button"

                  onClick={() => setView("queue")}

                  className="text-xs font-semibold text-info-700 hover:underline"

                >

                  Expand

                </button>

              </div>

              <div className="px-4 py-2.5 border-b border-border flex flex-wrap gap-1.5 bg-surface-app/60">

                {(["all", "critical", "high", "standard"] as const).map((p) => (

                  <button

                    key={p}

                    type="button"

                    onClick={() => setPriorityFilter(p)}

                    className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold capitalize border transition-colors ${

                      priorityFilter === p

                        ? "bg-navy text-white border-navy"

                        : "bg-white text-ink-secondary border-border hover:text-navy"

                    }`}

                  >

                    {p}

                  </button>

                ))}

              </div>

              <div className="divide-y divide-border max-h-[420px] overflow-y-auto">

                {filteredQueue.length === 0 ? (

                  <div className="p-6">

                    <EmptyState

                      title="No requests in queue"

                      description="New incoming emergency requests will appear here automatically."

                    />

                  </div>

                ) : (

                  filteredQueue.map((req) => {

                    const isSelected = selectedRequest?.id === req.id

                    return (

                      <div

                        key={req.id}

                        className={`p-4 transition-colors ${

                          isSelected ? "bg-navy-50/60" : "hover:bg-surface-app"

                        }`}

                      >

                        <div className="flex items-center justify-between gap-2">

                          <span className="font-mono text-xs font-bold text-navy">{req.id}</span>

                          <PriorityBadge priority={req.priority} />

                        </div>

                        <p className="text-sm font-bold text-navy mt-1.5">{req.category}</p>

                        <p className="text-xs text-ink-secondary mt-0.5 flex items-center gap-1">

                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />

                          {req.address} · {req.submittedAt}

                        </p>

                        <div className="mt-3 flex items-center justify-between gap-2">

                          <StatusBadge {...stageToBadge(req.stage)} />

                          <button

                            type="button"

                            onClick={() => openReview(req)}

                            className="text-xs font-semibold text-navy hover:text-action inline-flex items-center gap-1"

                          >

                            {req.stage === "received" || req.stage === "reviewing"

                              ? "Review & assign"

                              : "Manage"}

                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />

                          </button>

                        </div>

                      </div>

                    )

                  })

                )}

              </div>

            </section>



            {/* Center: Interactive Operational Map */}

            <section className="xl:col-span-5 space-y-4">

              {selectedRequest ? (
                <div className="h-[340px] sm:h-[420px] min-h-[340px] rounded-control overflow-hidden">
                  <PuneRequestMapDynamic
                    mode="tracking"
                    pickupLocation={null}
                    ambulanceLocation={null}
                    hospitalLocation={null}
                    routePoints={[]}
                    height={420}
                  />
                </div>
              ) : (
                <div className="h-[340px] sm:h-[420px] min-h-[340px] flex items-center justify-center bg-[#E9F0F4] rounded-card">
                  <p className="text-sm text-ink-muted">Select a request to view tracking.</p>
                </div>
              )}



              {/* Hospital Readiness Strip */}

              <div className="bg-white rounded-card border border-border p-4 shadow-card">

                <div className="flex items-center justify-between gap-2 mb-3">

                  <h3 className="text-sm font-bold text-navy">Hospital readiness</h3>

                  <button

                    type="button"

                    onClick={() => setView("hospitals")}

                    className="text-xs font-semibold text-info-700 hover:underline"

                  >

                    All facilities

                  </button>

                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">

                  {hospitals.slice(0, 2).map((h) => (

                    <div

                      key={h.id}

                      className="rounded-control border border-border bg-surface-app p-3 flex items-start justify-between gap-2"

                    >

                      <div className="min-w-0">

                        <p className="text-xs font-bold text-navy truncate">{h.shortName}</p>

                        <p className="text-[11px] text-ink-secondary tabular-nums mt-0.5">

                          ED {h.edAvailable} open · ICU {h.icuAvailable} open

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

                        label={

                          h.diversionStatus === "accepting"

                            ? "Accepting"

                            : h.diversionStatus === "limited"

                              ? "Limited"

                              : "Diverting"

                        }

                      />

                    </div>

                  ))}

                </div>

              </div>

            </section>



            {/* Right: Recommended Units for selected request */}

            <section className="xl:col-span-3 bg-white rounded-card border border-border shadow-card overflow-hidden">

              <div className="p-4 border-b border-border">

                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">

                  Recommended for {selectedRequest?.id}

                </p>

                <h2 className="text-sm font-bold text-navy mt-0.5">

                  Sorted by fit &amp; pickup ETA

                </h2>

              </div>

              <div className="p-3.5 space-y-3">

                {eligibleUnits.length === 0 ? (

                  <AlertBanner

                    tone="warning"

                    title="No units currently available"

                    description="Keep the request pending. Do not invent an arrival estimate."

                  />

                ) : (

                  eligibleUnits.slice(0, 2).map((unit, idx) => (

                    <div

                      key={unit.id}

                      className={`rounded-card border p-3.5 space-y-2.5 ${

                        idx === 0

                          ? "border-teal-200 bg-teal-50/40"

                          : "border-border bg-surface-app/60"

                      }`}

                    >

                      <div className="flex items-start justify-between gap-2">

                        <div>

                          <div className="flex items-center gap-1.5">

                            <span className="text-base font-bold text-navy">{unit.callSign}</span>

                            {idx === 0 && (

                              <span className="text-[10px] font-bold uppercase tracking-wide bg-teal text-white px-1.5 py-0.5 rounded">

                                Best fit

                              </span>

                            )}

                          </div>

                          <p className="text-xs text-ink-secondary">{unit.type}</p>

                        </div>

                        <StatusBadge tone="available" label="Ready" />

                      </div>

                      <div className="text-xs text-navy space-y-1 tabular-nums">

                        <p className="font-semibold">

                          {unit.etaToPickupMin ?? 7} min arrival · {unit.distanceKm ?? 2.8} km

                        </p>

                        <p className="text-ink-secondary">

                          {unit.driverName} · {unit.crewCount}-person crew

                        </p>

                        <p className="text-[11px] text-ink-muted">

                          {unit.capabilities.slice(0, 3).join(" · ")}

                        </p>

                      </div>

                      {selectedRequest &&

                        (selectedRequest.stage === "received" ||

                          selectedRequest.stage === "reviewing") && (

                          <Button

                            variant={idx === 0 ? "primary" : "secondary"}

                            size="sm"

                            fullWidth

                            onClick={() =>

                              setPendingAssign({ request: selectedRequest, ambulance: unit })

                            }

                          >

                            Assign {unit.callSign}

                          </Button>

                        )}

                    </div>

                  ))

                )}



                {selectedRequest && (

                  <Button

                    variant="secondary"

                    size="sm"

                    fullWidth

                    onClick={() => setView("review")}

                  >

                    Compare &amp; review request

                  </Button>

                )}

              </div>

            </section>

          </div>

        </div>

      )}



      {/* REVIEW & ASSIGN VIEW (Matches Figma Sheet 2: Review Emergency Request / Dispatch Assigned) */}

      {view === "review" && selectedRequest && (

        <div className="max-w-6xl mx-auto space-y-5">

          <div className="flex flex-wrap items-center justify-between gap-3">

            <button

              type="button"

              onClick={() => setView("overview")}

              className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:text-action min-h-[40px]"

            >

              <ArrowLeft className="h-4 w-4" aria-hidden="true" />

              Back to operations overview

            </button>

            <div className="flex items-center gap-2">

              <PriorityBadge priority={selectedRequest.priority} />

              <StatusBadge {...stageToBadge(selectedRequest.stage)} />

            </div>

          </div>



          {/* Assigned confirmation banner */}

          {selectedRequest.stage === "assigned" && (

            <AlertBanner

              tone="info"

              title={`${ambulances.find((a) => a.id === selectedRequest.assignedAmbulanceId)?.callSign ?? "Unit"} assigned to ${selectedRequest.id}`}

              description="Awaiting driver acknowledgement. The ambulance is not yet en route."

              action={

                <Link

                  href="/driver"

                  className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-control bg-navy text-white text-xs font-semibold"

                >

                  Open driver workspace

                </Link>

              }

            />

          )}



          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

            {/* Left Request Details */}

            <div className="lg:col-span-4 space-y-4">

              <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-4">

                <div>

                  <p className="font-mono text-xs font-bold text-ink-muted">

                    {selectedRequest.id} · Submitted {selectedRequest.submittedAt}

                  </p>

                  <h2 className="text-xl font-bold text-navy mt-1">

                    {selectedRequest.category}

                  </h2>

                  <p className="text-xs text-ink-secondary mt-0.5">

                    Reported information, not a medical diagnosis.

                  </p>

                </div>

                <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-border text-xs">

                  <div>

                    <dt className="text-ink-muted">Patient</dt>

                    <dd className="font-semibold text-navy mt-0.5">{selectedRequest.patientName}</dd>

                  </div>

                  <div>

                    <dt className="text-ink-muted">Callback</dt>

                    <dd className="font-semibold text-navy tabular-nums mt-0.5">

                      {selectedRequest.contactPhone}

                    </dd>

                  </div>

                  <div className="col-span-2">

                    <dt className="text-ink-muted">Pickup</dt>

                    <dd className="font-semibold text-navy mt-0.5">{selectedRequest.address}</dd>

                    {selectedRequest.landmark && (

                      <dd className="text-ink-secondary">{selectedRequest.landmark}</dd>

                    )}

                  </div>

                  <div>

                    <dt className="text-ink-muted">Patients</dt>

                    <dd className="font-semibold text-navy mt-0.5">

                      {selectedRequest.patientCount}

                    </dd>

                  </div>

                  <div>

                    <dt className="text-ink-muted">Receiving facility</dt>

                    <dd className="font-semibold text-navy mt-0.5">

                      {hospitals.find((h) => h.id === selectedHospitalId)?.shortName ?? "—"}

                    </dd>

                  </div>

                </dl>



                {(selectedRequest.stage === "received" || selectedRequest.stage === "reviewing") && (

                  <div className="pt-3 border-t border-border">

                    <label

                      htmlFor="receiving-hosp-select"

                      className="block text-xs font-semibold text-navy mb-1.5"

                    >

                      Receiving hospital

                    </label>

                    <select

                      id="receiving-hosp-select"

                      value={selectedHospitalId}

                      onChange={(e) => setSelectedHospitalId(e.target.value)}

                      className="w-full min-h-[42px] px-3 rounded-control border border-border-strong bg-white text-xs text-navy"

                    >

                      {hospitals.map((h) => (

                        <option key={h.id} value={h.id}>

                          {h.name} ({h.diversionStatus} · ED {h.edAvailable})

                        </option>

                      ))}

                    </select>

                  </div>

                )}

              </div>



              <div className="bg-white rounded-card border border-border p-5 shadow-card">

                <h3 className="text-sm font-bold text-navy mb-3">Dispatch progress</h3>

                <JourneyTimeline currentStage={selectedRequest.stage} compact />

              </div>

            </div>



            {/* Right: Compare Units OR Active Route Map */}

            <div className="lg:col-span-8 space-y-4">

              {selectedRequest.stage === "received" || selectedRequest.stage === "reviewing" ? (

                <>

                  <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-4">

                    <div className="flex flex-wrap items-center justify-between gap-2">

                      <div>

                        <h3 className="text-base font-bold text-navy">

                          Compare recommended ambulances

                        </h3>

                        <p className="text-xs text-ink-secondary">

                          Ranked by pickup ETA, equipment capability, crew readiness, and hospital status.

                        </p>

                      </div>

                      <StatusBadge tone="available" label={`${eligibleUnits.length} eligible`} />

                    </div>



                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                      {eligibleUnits.slice(0, 4).map((unit, idx) => (

                        <div

                          key={unit.id}

                          className={`rounded-card border p-4 flex flex-col justify-between gap-4 ${

                            idx === 0

                              ? "border-teal bg-teal-50/40"

                              : "border-border bg-surface-app/60"

                          }`}

                        >

                          <div className="space-y-2">

                            <div className="flex items-start justify-between gap-2">

                              <div>

                                <div className="flex items-center gap-2">

                                  <span className="text-lg font-bold text-navy">{unit.callSign}</span>

                                  {idx === 0 && (

                                    <span className="text-[10px] font-bold uppercase tracking-wide bg-teal text-white px-2 py-0.5 rounded">

                                      Recommended

                                    </span>

                                  )}

                                </div>

                                <p className="text-xs text-ink-secondary">{unit.type}</p>

                              </div>

                              <span className="text-right tabular-nums">

                                <span className="block text-base font-bold text-navy">

                                  {unit.etaToPickupMin ?? 7} min

                                </span>

                                <span className="block text-[11px] text-ink-muted">

                                  {unit.distanceKm ?? 2.8} km

                                </span>

                              </span>

                            </div>

                            <p className="text-xs text-navy flex items-center gap-1.5">

                              <Users className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />

                              {unit.driverName} · {unit.crewCount}-person crew ready

                            </p>

                            <div className="flex flex-wrap gap-1.5 pt-1">

                              {unit.capabilities.map((cap) => (

                                <span

                                  key={cap}

                                  className="text-[11px] font-medium px-2 py-0.5 rounded bg-white border border-border text-ink-secondary"

                                >

                                  {cap}

                                </span>

                              ))}

                            </div>

                          </div>

                          <Button

                            variant={idx === 0 ? "primary" : "secondary"}

                            fullWidth

                            onClick={() =>

                              setPendingAssign({ request: selectedRequest, ambulance: unit })

                            }

                          >

                            {idx === 0 ? `Assign ${unit.callSign}` : `Choose ${unit.callSign}`}

                          </Button>

                        </div>

                      ))}

                    </div>

                  </div>



                  {/* Explainability card matching Figma */}

                  {eligibleUnits[0] && (

                    <div className="bg-white rounded-card border border-border p-5 shadow-card">

                      <h3 className="text-sm font-bold text-navy mb-3">

                        Why {eligibleUnits[0].callSign} is the best match

                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">

                        {[

                          { label: "Pickup proximity", val: "Shortest eligible simulated pickup ETA" },

                          { label: "Vehicle capabilities", val: `${eligibleUnits[0].shortType} equipment verified ready` },

                          { label: "Crew readiness", val: `${eligibleUnits[0].crewCount}-person crew available now` },

                          { label: "Receiving facility", val: "No facility selected" },

                        ].map((item) => (

                          <div key={item.label} className="flex items-start gap-2">

                            <CheckCircle2 className="h-4 w-4 text-teal shrink-0 mt-0.5" aria-hidden="true" />

                            <div>

                              <p className="font-semibold text-navy">{item.label}</p>

                              <p className="text-ink-secondary">{item.val}</p>

                            </div>

                          </div>

                        ))}

                      </div>

                      <p className="text-[11px] text-ink-muted mt-4 pt-3 border-t border-border">

                        Recommendations support dispatcher judgment. Manual selection of any eligible unit is always available.

                      </p>

                    </div>

                  )}

                </>

              ) : (

                <div className="space-y-4">

                  <div className="h-[380px] min-h-[340px] rounded-control overflow-hidden">
                    <PuneRequestMapDynamic
                      mode="tracking"
                      pickupLocation={null}
                      ambulanceLocation={null}
                      hospitalLocation={null}
                      routePoints={[]}
                      height={380}
                    />
                  </div>

                  <div className="bg-white rounded-card border border-border p-4 shadow-card flex flex-wrap items-center justify-between gap-3">

                    <div className="text-xs text-ink-secondary">

                      Coordinate status or jump to the driver/patient view for this request.

                    </div>

                    <div className="flex flex-wrap gap-2">

                      {selectedRequest.stage === "assigned" && (

                        <Button

                          variant="secondary"

                          size="sm"

                          onClick={() => {

                            advanceRequestStage(selectedRequest.id, "enroute_pickup", "dispatcher")

                            showToast("Demo status updated", "info", "Marked unit en route.")

                          }}

                        >

                          Simulate crew accepted

                        </Button>

                      )}

                      <Link

                        href="/patient?tab=track"

                        className="inline-flex items-center justify-center min-h-[38px] px-3.5 rounded-control bg-navy text-white text-xs font-semibold hover:bg-navy-800"

                      >

                        View patient tracking

                      </Link>

                    </div>

                  </div>

                </div>

              )}

            </div>

          </div>

        </div>

      )}



      {/* QUEUE TABLE VIEW */}

      {view === "queue" && (

        <div className="bg-white rounded-card border border-border shadow-card overflow-hidden">

          <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">

            <h2 className="text-base font-bold text-navy">All active emergency requests</h2>

            <div className="flex flex-wrap gap-1.5">

              {(["all", "critical", "high", "standard"] as const).map((p) => (

                <button

                  key={p}

                  type="button"

                  onClick={() => setPriorityFilter(p)}

                  className={`min-h-[34px] px-3 rounded-full text-xs font-semibold capitalize border ${

                    priorityFilter === p

                      ? "bg-navy text-white border-navy"

                      : "bg-white text-ink-secondary border-border"

                  }`}

                >

                  {p}

                </button>

              ))}

            </div>

          </div>

          <div className="overflow-x-auto">

            <table className="w-full text-sm text-left min-w-[680px]">

              <thead className="bg-surface-app text-[11px] font-semibold uppercase tracking-wider text-ink-muted border-b border-border">

                <tr>

                  <th className="px-4 py-3">Request</th>

                  <th className="px-4 py-3">Reported emergency</th>

                  <th className="px-4 py-3">Pickup</th>

                  <th className="px-4 py-3">Priority</th>

                  <th className="px-4 py-3">Status</th>

                  <th className="px-4 py-3 text-right">Action</th>

                </tr>

              </thead>

              <tbody className="divide-y divide-border">

                {filteredQueue.map((r) => (

                  <tr key={r.id} className="hover:bg-surface-app/60">

                    <td className="px-4 py-3.5 font-mono text-xs font-bold text-navy">{r.id}</td>

                    <td className="px-4 py-3.5 font-semibold text-navy">{r.category}</td>

                    <td className="px-4 py-3.5 text-xs text-ink-secondary">{r.address}</td>

                    <td className="px-4 py-3.5">

                      <PriorityBadge priority={r.priority} />

                    </td>

                    <td className="px-4 py-3.5">

                      <StatusBadge {...stageToBadge(r.stage)} />

                    </td>

                    <td className="px-4 py-3.5 text-right">

                      <Button variant="secondary" size="sm" onClick={() => openReview(r)}>

                        Review

                      </Button>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        </div>

      )}



      {/* FULL MAP VIEW */}

      {view === "map" && (

        <div className="space-y-4">

          {selectedRequest ? (
            <div className="h-[520px] lg:h-[620px] min-h-[340px] rounded-control overflow-hidden">
              <PuneRequestMapDynamic
                mode="tracking"
                pickupLocation={null}
                ambulanceLocation={null}
                hospitalLocation={null}
                routePoints={[]}
                height={620}
              />
            </div>
          ) : (
            <div className="h-[520px] lg:h-[620px] min-h-[340px] flex items-center justify-center bg-[#E9F0F4] rounded-card">
              <p className="text-sm text-ink-muted">Select a request to view tracking.</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">

            {ambulances.map((a) => (

              <div

                key={a.id}

                className="bg-white rounded-card border border-border p-3.5 shadow-card flex items-center justify-between gap-2"

              >

                <div>

                  <p className="text-sm font-bold text-navy flex items-center gap-1.5">

                    <Ambulance className="h-4 w-4 text-ink-muted" aria-hidden="true" />

                    {a.callSign}

                    <span className="text-xs font-normal text-ink-muted">({a.shortType})</span>

                  </p>

                  <p className="text-xs text-ink-secondary mt-0.5">{a.driverName}</p>

                </div>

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

              </div>

            ))}

          </div>

        </div>

      )}



      {/* ACTIVE DISPATCHES VIEW */}

      {view === "active" && (

        <div className="space-y-4">

          {activeDispatches.length === 0 ? (

            <EmptyState

              title="No active dispatches"

              description="Assign an available unit from the emergency queue to start a dispatch."

            />

          ) : (

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

              {activeDispatches.map((r) => {

                const amb = ambulances.find((a) => a.id === r.assignedAmbulanceId)

                const hosp = hospitals.find((h) => h.id === r.receivingHospitalId)

                return (

                  <div

                    key={r.id}

                    className="bg-white rounded-card border border-border p-5 shadow-card space-y-3"

                  >

                    <div className="flex items-center justify-between gap-2">

                      <span className="font-mono text-xs font-bold text-navy">{r.id}</span>

                      <StatusBadge {...stageToBadge(r.stage)} />

                    </div>

                    <div>

                      <h3 className="text-base font-bold text-navy">{r.category}</h3>

                      <p className="text-xs text-ink-secondary mt-0.5">

                        Unit <strong className="text-navy">{amb?.callSign ?? "—"}</strong> ({amb?.driverName ?? "Crew"}) →{" "}

                        {hosp?.shortName ?? "TBD"}

                      </p>

                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-border">

                      <span className="text-xs text-ink-muted flex items-center gap-1 tabular-nums">

                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />

                        Updated {r.updatedAt}

                      </span>

                      <Button variant="secondary" size="sm" onClick={() => openReview(r)}>

                        Inspect

                      </Button>

                    </div>

                  </div>

                )

              })}

            </div>

          )}

        </div>

      )}



      {/* HOSPITAL READINESS VIEW */}

        {view === "live" && (
    <div className="bg-white rounded-card border border-border shadow-card overflow-hidden">
      <LiveDispatchWorkflow />
    </div>
  )}
  {view === "hospitals" && (

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

          {hospitals.map((h) => (

            <div

              key={h.id}

              className="bg-white rounded-card border border-border p-5 shadow-card space-y-3"

            >

              <div className="flex items-start justify-between gap-2">

                <div>

                  <h3 className="text-base font-bold text-navy">{h.name}</h3>

                  <p className="text-xs text-ink-secondary">

                    {h.department} · Trauma Level {h.traumaLevel}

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

                  label={

                    h.diversionStatus === "accepting"

                      ? "Accepting"

                      : h.diversionStatus === "limited"

                        ? "Limited"

                        : "Diverting"

                  }

                />

              </div>

              <div className="grid grid-cols-3 gap-2 text-center bg-surface-app rounded-control p-3">

                <div>

                  <p className="text-lg font-bold text-navy tabular-nums">{h.edAvailable}</p>

                  <p className="text-[11px] text-ink-muted">ED open</p>

                </div>

                <div>

                  <p className="text-lg font-bold text-navy tabular-nums">{h.icuAvailable}</p>

                  <p className="text-[11px] text-ink-muted">ICU open</p>

                </div>

                <div>

                  <p className="text-lg font-bold text-navy tabular-nums">

                    {h.totalBeds - h.occupiedBeds}

                  </p>

                  <p className="text-[11px] text-ink-muted">Total free</p>

                </div>

              </div>

              <p className="text-[11px] text-ink-muted">

                Updated {h.updatedAt} · Demo capacity · {h.capabilities.join(" · ")}

              </p>

            </div>

          ))}

        </div>

      )}



      {/* ALERTS & ACTIVITY VIEW */}

      {view === "activity" && (

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">

            <h2 className="text-base font-bold text-navy flex items-center gap-2">

              <AlertCircle className="h-4 w-4 text-warning" aria-hidden="true" />

              Operational alerts

            </h2>

            <div className="divide-y divide-border">

              {notifications.map((n) => (

                <div key={n.id} className="py-3">

                  <div className="flex items-center justify-between gap-2">

                    <p className="text-sm font-semibold text-navy">{n.title}</p>

                    <span className="text-xs text-ink-muted tabular-nums">{n.time}</span>

                  </div>

                  <p className="text-xs text-ink-secondary mt-0.5">{n.message}</p>

                </div>

              ))}

            </div>

          </div>



          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">

            <h2 className="text-base font-bold text-navy flex items-center gap-2">

              <ShieldCheck className="h-4 w-4 text-teal" aria-hidden="true" />

              Recent activity timeline

            </h2>

            <div className="divide-y divide-border">

              {auditLogs.slice(0, 8).map((log) => (

                <div key={log.id} className="py-3 flex items-start justify-between gap-3">

                  <div>

                    <p className="text-sm font-semibold text-navy">{log.action}</p>

                    <p className="text-xs text-ink-secondary">

                      {log.actor} · {log.target}

                    </p>

                  </div>

                  <span className="text-xs text-ink-muted tabular-nums shrink-0">

                    {log.timestamp}

                  </span>

                </div>

              ))}

            </div>

          </div>

        </div>

      )}



      {/* Confirm Assignment Modal (matching Figma sheet 2) */}

      <Modal

        open={!!pendingAssign}

        onClose={() => setPendingAssign(null)}

        eyebrow="Review assignment"

        title={`Assign ambulance ${pendingAssign?.ambulance.callSign ?? ""}?`}

        description={

          pendingAssign

            ? `The crew (${pendingAssign.ambulance.driverName}) will receive a pickup at ${pendingAssign.request.address} for request ${pendingAssign.request.id}. The patient will see that a unit was assigned.`

            : undefined

        }

        size="sm"

      >

        <div className="flex flex-col-reverse sm:flex-row gap-2.5">

          <Button variant="secondary" fullWidth onClick={() => setPendingAssign(null)}>

            Go back

          </Button>

          <Button variant="primary" fullWidth onClick={handleConfirmAssign}>

            Confirm assignment

          </Button>

        </div>

      </Modal>

          {/* M4 Live Tracking Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6">
        <LiveDispatcherTracking />
      </div>
    </AppShell>
  )
}
