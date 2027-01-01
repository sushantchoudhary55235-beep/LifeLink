"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  Ambulance,
  ArrowRight,
  Bell,
  ChevronRight,
  Clock,
  ClipboardList,
  Home,
  MapPin,
  Navigation,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  ShieldCheck,
  User,
} from "lucide-react"
import { useDemo } from "@/lib/demo-store"
import { useAuth } from "@/lib/auth-context"
import { normalizeRole } from "@/lib/auth"
import { apiFetch, ROUTES } from "@/lib/api"
import { fetchPatientRequests, type TrackingRequest } from "@/lib/tracking-api"
import { AppShell, type ShellNavItem } from "@/components/ui/AppShell"
import { Button } from "@/components/ui/Button"
import { PriorityBadge, stageToBadge, StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import PuneRequestMapDynamic from "@/components/ui/PuneRequestMapDynamic"
import { JourneyTimeline } from "@/components/ui/JourneyTimeline"
import { Modal } from "@/components/ui/Modal"
import { EmptyState } from "@/components/ui/EmptyState"
import { useToast } from "@/components/ui/Toast"
import { BookingFlow } from "./BookingFlow"
import { LivePatientTracking } from "./LivePatientTracking"

type PatientTab = "home" | "requests" | "tracking" | "profile" | "book" | "notifications"

type PatientMode = "live" | "demo"

export function PatientPortal({ defaultTab }: { defaultTab?: PatientTab }) {
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const {
    requests,
    ambulances,
    hospitals,
    notifications,
    activePatientRequestId,
    trackingPaused,
    lastSyncedAt,
    cancelRequest,
    toggleTrackingPaused,
    markAllNotificationsRead,
  } = useDemo()
  const { showToast } = useToast()

  // Mode handling: explicit, persisted, auth-driven. Never silently fall back to demo.
  const initialMode: PatientMode =
    searchParams.get("mode") === "demo"
      ? "demo"
      : searchParams.get("mode") === "live"
        ? "live"
        : typeof window !== "undefined" &&
            window.localStorage.getItem("lifelink-patient-mode") === "demo"
          ? "demo"
          : "live"
  const [mode, setMode] = useState<PatientMode>(initialMode)

  useEffect(() => {
    try {
      window.localStorage.setItem("lifelink-patient-mode", mode)
    } catch {
      // ignore storage errors
    }
  }, [mode])

  const [liveRequests, setLiveRequests] = useState<TrackingRequest[]>([])
  const [liveRequestsError, setLiveRequestsError] = useState<string | null>(null)
  const [liveRequestsLoading, setLiveRequestsLoading] = useState(false)
  const [liveRequestsLoaded, setLiveRequestsLoaded] = useState(false)

  const loadLiveRequests = useCallback(async () => {
    if (mode !== "live") return
    setLiveRequestsLoading(true)
    setLiveRequestsError(null)
    try {
      const data = await fetchPatientRequests()
      setLiveRequests(data)
    } catch (err) {
      setLiveRequests([])
      setLiveRequestsError(
        err instanceof Error ? err.message : "Failed to load backend requests"
      )
    } finally {
      setLiveRequestsLoading(false)
      setLiveRequestsLoaded(true)
    }
  }, [mode])

  useEffect(() => {
    if (mode === "live") {
      loadLiveRequests()
    } else {
      setLiveRequests([])
      setLiveRequestsError(null)
      setLiveRequestsLoading(false)
      setLiveRequestsLoaded(false)
    }
  }, [mode, loadLiveRequests])

  useEffect(() => {
    if (mode !== "live") return
    const onFocus = () => loadLiveRequests()
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [mode, loadLiveRequests])

  const initialTab = (searchParams.get("tab") as PatientTab | null) ?? defaultTab ?? "home"
  const [tab, setTab] = useState<PatientTab>(initialTab)

  const [selectedRequestId, setSelectedRequestId] = useState<string>(() => {
    const paramId = searchParams.get("requestId")
    if (paramId) return paramId
    if (mode === "demo") return "LL-2048"
    return ""
  })
  const [historyFilter, setHistoryFilter] = useState<"all" | "active" | "completed" | "cancelled">("all")
  const [cancelOpen, setCancelOpen] = useState(false)
  const [journeyOpen, setJourneyOpen] = useState(false)
  const [contactOpen, setContactOpen] = useState(false)

  const activeRequest = useMemo(() => {
    if (mode === "live") {
      if (selectedRequestId) {
        const found = requests.find((r) => r.id === selectedRequestId)
        if (found) return found
      }
      // Fall back to first available request in live mode
      return requests[0] ?? null
    }
    // Demo mode: use LL-2048 fixture or first request
    return requests.find((r) => r.id === "LL-2048") ?? requests[0] ?? null
  }, [mode, requests, selectedRequestId])

  const assignedAmbulance = ambulances.find((a) => a.id === activeRequest?.assignedAmbulanceId)
  const receivingHospital = hospitals.find((h) => h.id === activeRequest?.receivingHospitalId)
  const patientNotifications = notifications.filter((n) => n.role === "patient" || n.role === "all")
  const unreadCount = patientNotifications.filter((n) => !n.read).length

  const filteredRequests = requests.filter((r) => {
    if (historyFilter === "active") return r.stage !== "handover_completed" && r.stage !== "cancelled"
    if (historyFilter === "completed") return r.stage === "handover_completed"
    if (historyFilter === "cancelled") return r.stage === "cancelled"
    return true
  })

  const navItems: ShellNavItem[] = [
    { id: "home", label: "Home", icon: Home },
    { id: "requests", label: "My Requests", icon: ClipboardList },
    { id: "tracking", label: "Live Tracking", icon: Navigation },
    { id: "profile", label: "Profile", icon: User },
    { id: "book", label: "Book Ambulance", icon: Plus },
    { id: "notifications", label: "Notifications", icon: Bell, badge: unreadCount },
  ]

  const isTrackingLive =
    activeRequest &&
    ["enroute_pickup", "arrived_pickup", "patient_onboard", "enroute_hospital", "arrived_hospital"].includes(
      activeRequest.stage
    )

  return (
    <AppShell
      portalLabel={
        tab === "book"
          ? "Request an ambulance"
          : tab === "tracking"
            ? "Live tracking"
            : tab === "requests"
              ? "Your requests"
              : tab === "profile"
                ? "Your profile"
                : tab === "notifications"
                  ? "Notifications"
                  : "Patient Portal"
      }
      portalSubtitle={
        mode === "demo"
          ? "Demo mode"
          : mode === "live" && (activeRequest || liveRequests.length > 0)
            ? `${activeRequest?.id ?? liveRequests[0]?.id}`
            : "No active request"
      }
      userLabel={
        mode === "live" && user?.first_name
          ? user.first_name
          : "Alex Morgan"
      }
      userRole={
        mode === "live" && user?.role
          ? normalizeRole(user.role) ?? "Patient"
          : "Patient"
      }
      navItems={navItems}
      activeId={tab}
      onSelectNav={(id) => setTab(id as PatientTab)}
      sidebarTheme="dark"
      headerExtra={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode(mode === "live" ? "demo" : "live")}
            aria-label="Toggle mode"
            className={`min-h-[38px] px-3 rounded-control border text-xs font-semibold transition-colors transition-transform active:scale-[0.97] active:duration-150 ${
              mode === "live"
                ? "bg-teal-50 border-teal-200 text-teal-700 hover:bg-teal-100"
                : "bg-surface-app border-border text-ink-secondary hover:bg-navy-50 hover:text-navy"
            }`}
          >
            {mode === "live" ? "Live" : "Demo"}
          </button>
          <button
            type="button"
            onClick={() => setTab("notifications")}
            aria-label="Open notifications"
            className="relative h-10 w-10 rounded-control border border-border bg-white inline-flex items-center justify-center text-navy hover:bg-surface-app"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-action text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      }
    >
      {/* HOME VIEW */}
      {tab === "home" && (
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Welcome section */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                {mode === "live" && user?.first_name ? `Welcome, ${user.first_name}` : "Welcome, Alex"}
              </p>
              <h2 className="text-[26px] sm:text-[28px] font-bold text-navy mt-0.5">
                Patient Dashboard
              </h2>
              <p className="text-sm text-ink-secondary mt-1">
                {mode === "live"
                  ? "Your emergency requests and tracking."
                  : "Demo Mode — synthetic data for demonstration."}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                mode === "live"
                  ? "bg-teal-50 border-teal-200 text-teal-700"
                  : "bg-surface-app border-border text-ink-secondary"
              }`}
            >
              {mode === "live" ? "Live Mode" : "Demo Mode"}
            </span>
          </div>

          {/* Quick actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setTab("book")}
              className="bg-white rounded-card border border-border p-4 shadow-card text-left hover:border-navy/40 transition-colors"
            >
              <p className="text-sm font-bold text-navy">Book Ambulance</p>
              <p className="text-xs text-ink-secondary mt-0.5">Request emergency transport</p>
            </button>
            <button
              type="button"
              onClick={() => setTab("requests")}
              className="bg-white rounded-card border border-border p-4 shadow-card text-left hover:border-navy/40 transition-colors"
            >
              <p className="text-sm font-bold text-navy">My Requests</p>
              <p className="text-xs text-ink-secondary mt-0.5">View request history</p>
            </button>
            <button
              type="button"
              onClick={() => setTab("tracking")}
              className="bg-white rounded-card border border-border p-4 shadow-card text-left hover:border-navy/40 transition-colors"
            >
              <p className="text-sm font-bold text-navy">Live Tracking</p>
              <p className="text-xs text-ink-secondary mt-0.5">Track active request</p>
            </button>
            <button
              type="button"
              onClick={() => setTab("profile")}
              className="bg-white rounded-card border border-border p-4 shadow-card text-left hover:border-navy/40 transition-colors"
            >
              <p className="text-sm font-bold text-navy">Profile</p>
              <p className="text-xs text-ink-secondary mt-0.5">Account details</p>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-panel bg-navy text-white p-6 shadow-elevated">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Emergency Transport
                </p>
                <h3 className="text-2xl font-bold text-white mt-1">Need an ambulance?</h3>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
                  Confirm your pickup location and tell us what happened. A dispatcher reviews every request before assigning a crew.
                </p>
                <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
                  <Button
                    variant="emergency"
                    size="lg"
                    onClick={() => setTab("book")}
                    className="flex-1"
                  >
                    <Ambulance className="h-5 w-5" aria-hidden="true" />
                    Request ambulance
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => setTab("tracking")}
                    className="bg-white/10 text-white border-white/20 hover:bg-white/20"
                  >
                    Track existing request
                  </Button>
                </div>
              </div>

              <AlertBanner
                tone="info"
                title="Prototype notice"
                description="If LifeLink is unavailable or this is a real emergency, call your local emergency number immediately."
              />
            </div>

            {/* Active Request + Recent History */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-card border border-border p-5 shadow-card">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-bold text-navy">Active request</h3>
                  {activeRequest && (
                    <span className="font-mono text-xs font-semibold text-ink-muted">
                      {activeRequest.id}
                    </span>
                  )}
                </div>

                {activeRequest ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <PriorityBadge priority={activeRequest.priority} />
                      <StatusBadge {...stageToBadge(activeRequest.stage)} />
                    </div>
                    <div>
                      <p className="text-base font-bold text-navy">{activeRequest.category}</p>
                      <p className="text-xs text-ink-secondary mt-0.5 flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {activeRequest.address}
                      </p>
                    </div>
                    {/* Emergency overview: ambulance and ETA only when available */}
                    {assignedAmbulance && (
                      <div className="pt-2 border-t border-border">
                        <p className="text-xs text-ink-muted">Assigned ambulance</p>
                        <p className="text-sm font-semibold text-navy">
                          {assignedAmbulance.callSign} · {assignedAmbulance.type}
                        </p>
                      </div>
                    )}
                    {activeRequest.etaPickupMin != null && (
                      <div>
                        <p className="text-xs text-ink-muted">Estimated pickup</p>
                        <p className="text-sm font-semibold text-navy tabular-nums">
                          {activeRequest.etaPickupMin} min
                        </p>
                      </div>
                    )}
                    <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                      <span className="text-xs text-ink-muted tabular-nums">
                        Updated {activeRequest.updatedAt} <span className="tabular-nums">· just now</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab("tracking")}
                        className="text-xs font-semibold text-navy hover:text-action inline-flex items-center gap-1"
                      >
                        {isTrackingLive ? "Track ambulance" : "View status"}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm text-ink-secondary">
                      No active request in progress. You have no emergency requests yet.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="primary" size="sm" onClick={() => setTab("book")}>
                        Book ambulance
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => setTab("requests")}>
                        My Requests
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Recent requests (demo mode) or live backend requests (live mode) */}
              <div className="bg-white rounded-card border border-border p-5 shadow-card">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-navy">
                    {mode === "live" ? "Recent requests" : "Recent requests"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab("requests")}
                    className="text-xs font-semibold text-info-700 hover:underline"
                  >
                    View all
                  </button>
                </div>

                {mode === "live" ? (
                  <>
                    {liveRequestsLoading && (
                      <>
                        <p className="text-sm text-ink-muted">Loading your requests…</p>
                        <div className="h-10 w-full rounded-xl bg-surface-app/30 animate-pulse mb-2"/>
                      </>
                    )}
                    {!liveRequestsLoading && liveRequestsError && (
                      <AlertBanner
                        tone="error"
                        title="Could not load requests"
                        description={liveRequestsError}
                        action={
                          <Button variant="secondary" size="sm" onClick={() => loadLiveRequests()}>
                            Retry
                          </Button>
                        }
                      />
                    )}
                    {!liveRequestsLoading && !liveRequestsError && liveRequests.length === 0 && (
                      <EmptyState
                        title="No requests yet"
                        description="You have no emergency requests. Book an ambulance to get started."
                      />
                    )}
                    {!liveRequestsLoading && !liveRequestsError && liveRequests.length > 0 && (
                      <div className="divide-y divide-border">
                        {liveRequests.slice(0, 3).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              setSelectedRequestId(r.id)
                              setTab("tracking")
                            }}
                            className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-app -mx-2 px-2 rounded-control"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-navy truncate">
                                {r.address_text ?? "Emergency request"}
                              </p>
                              <p className="text-xs text-ink-secondary truncate">
                                {r.id.slice(0, 8)}… · {r.created_at}
                              </p>
                            </div>
                            <StatusBadge
                              tone={
                                r.status === "pending"
                                  ? "available"
                                  : r.status === "cancelled"
                                    ? "offline"
                                    : "enroute"
                              }
                              label={r.status}
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {requests.length === 0 ? (
                      <EmptyState
                        title="No requests yet"
                        description="You have no emergency requests. Book an ambulance to get started."
                      />
                    ) : (
                      <div className="divide-y divide-border">
                        {requests.slice(0, 3).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              setSelectedRequestId(r.id)
                              setTab("tracking")
                            }}
                            className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-app -mx-2 px-2 rounded-control"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-navy truncate">{r.category}</p>
                              <p className="text-xs text-ink-secondary truncate">
                                {r.id} · {r.submittedAt} · {r.priority}
                              </p>
                            </div>
                            <StatusBadge {...stageToBadge(r.stage)} />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOOKING VIEW */}
      {tab === "book" && (
        <BookingFlow
          onCancel={() => setTab("home")}
          onSubmitted={(req) => {
            setSelectedRequestId(req.id)
            if (mode === "live") loadLiveRequests()
            setTab("tracking")
          }}
        />
      )}

      {/* TRACKING VIEW */}
      {tab === "tracking" && mode === "live" && (
        <div className="max-w-5xl mx-auto space-y-5">
          <LivePatientTracking />
        </div>
      )}

      {tab === "tracking" && mode === "demo" && activeRequest && (
        <div className="max-w-5xl mx-auto space-y-5">
          {/* Request selector + demo controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-card border border-border p-4 shadow-card">
            <div className="flex items-center gap-3 min-w-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-ink-muted">
                    REQUEST {activeRequest.id}
                  </span>
                  <PriorityBadge priority={activeRequest.priority} />
                  <StatusBadge {...stageToBadge(activeRequest.stage)} />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-navy mt-1">
                  {activeRequest.stage === "received" || activeRequest.stage === "reviewing"
                    ? "Request received"
                    : activeRequest.stage === "assigned"
                      ? "A crew is assigned"
                      : activeRequest.stage === "enroute_pickup"
                        ? "Ambulance en route"
                        : activeRequest.stage === "arrived_pickup"
                          ? "Arrived at pickup"
                          : activeRequest.stage === "patient_onboard"
                            ? "Patient onboard"
                            : activeRequest.stage === "enroute_hospital"
                              ? "En route to hospital"
                              : activeRequest.stage === "arrived_hospital"
                                ? "Arrived at hospital"
                                : activeRequest.stage === "handover_completed"
                                  ? "Handover completed"
                                  : "Request cancelled"}
                </h2>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={toggleTrackingPaused}>
                {trackingPaused ? (
                  <>
                    <PlayCircle className="h-4 w-4 text-teal" aria-hidden="true" />
                    Resume updates
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-4 w-4 text-warning" aria-hidden="true" />
                    Pause updates
                  </>
                )}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setJourneyOpen(true)}>
                Journey details
              </Button>
            </div>
          </div>

          {trackingPaused && (
            <AlertBanner
              tone="warning"
              title="Location updates are paused"
              description={`The last known simulated map position remains visible (updated ${lastSyncedAt}). Progress is preserved when updates resume.`}
              action={
                <Button variant="secondary" size="sm" onClick={toggleTrackingPaused}>
                  Reconnect
                </Button>
              }
            />
          )}

          {/* Split view: Map + Status Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="h-[340px] sm:h-[420px] lg:h-[480px] min-h-[340px] rounded-control overflow-hidden">
                <PuneRequestMapDynamic
                  mode="tracking"
                  pickupLocation={activeRequest?.address ? null : null}
                  ambulanceLocation={null}
                  hospitalLocation={null}
                  routePoints={[]}
                  height={480}
                />
              </div>

              {/* Bottom-sheet style ETA summary */}
              {isTrackingLive && assignedAmbulance && (
                <div className="bg-white rounded-card border border-border p-4 sm:p-5 shadow-card">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        {activeRequest.stage === "enroute_hospital"
                          ? "Estimated hospital arrival"
                          : activeRequest.stage === "arrived_pickup"
                            ? "Pickup status"
                            : "Estimated pickup"}
                      </p>
                      <p className="text-2xl font-bold text-navy tabular-nums mt-0.5">
                        {activeRequest.stage === "arrived_pickup"
                          ? "Arrived"
                          : activeRequest.stage === "arrived_hospital"
                            ? "At emergency bay"
                            : activeRequest.stage === "enroute_hospital"
                              ? `${activeRequest.etaHospitalMin ?? 8} min`
                              : `${activeRequest.etaPickupMin ?? 6} min`}
                      </p>
                      <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                        {activeRequest.stage === "enroute_hospital"
                          ? `${activeRequest.distanceHospitalKm ?? 3.1} km to ${receivingHospital?.shortName ?? "hospital"}`
                          : activeRequest.stage === "arrived_pickup"
                            ? activeRequest.address
                            : `${activeRequest.distancePickupKm ?? 2.3} km remaining · Demo estimate`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setContactOpen(true)}>
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        Contact driver
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => setJourneyOpen(true)}>
                        View journey
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Status & Details Column */}
            <div className="lg:col-span-5 space-y-4">
              {/* Allocation state banner */}
              {(activeRequest.stage === "received" || activeRequest.stage === "reviewing") && (
                <AlertBanner
                  tone="warning"
                  title="Dispatcher review in progress"
                  description="No ambulance has been dispatched yet. A dispatcher is comparing nearby available units."
                  action={
                    <Link
                      href="/dispatch"
                      className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-control bg-navy text-white text-xs font-semibold"
                    >
                      Open dispatcher view
                    </Link>
                  }
                />
              )}

              {activeRequest.stage === "assigned" && (
                <AlertBanner
                  tone="info"
                  title="Awaiting driver acknowledgement"
                  description="The dispatcher assigned a unit, but live tracking starts after the crew accepts the assignment."
                  action={
                    <Link
                      href="/driver"
                      className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-control bg-navy text-white text-xs font-semibold"
                    >
                      Open driver view
                    </Link>
                  }
                />
              )}

              {activeRequest.hospitalAcknowledged && activeRequest.stage !== "handover_completed" && (
                <AlertBanner
                  tone="success"
                  title="Hospital acknowledged"
                  description={`${receivingHospital?.name ?? "Receiving hospital"} is preparing for arrival.`}
                />
              )}

              {/* Assigned Unit & Driver Card */}
              {assignedAmbulance && activeRequest.stage !== "cancelled" && (
                <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        Assigned ambulance
                      </p>
                      <h3 className="text-lg font-bold text-navy mt-0.5">
                        {assignedAmbulance.callSign} · {assignedAmbulance.type}
                      </h3>
                    </div>
                    <StatusBadge tone="available" label={assignedAmbulance.shortType} />
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border text-xs">
                    <div>
                      <p className="text-ink-muted">Driver</p>
                      <p className="font-semibold text-navy mt-0.5">{assignedAmbulance.driverName}</p>
                      <p className="text-ink-secondary">{assignedAmbulance.crewCount}-person crew</p>
                    </div>
                    <div>
                      <p className="text-ink-muted">Registration</p>
                      <p className="font-mono font-semibold text-navy mt-0.5">
                        {assignedAmbulance.registration}
                      </p>
                      <p className="text-ink-secondary truncate">
                        {assignedAmbulance.capabilities.slice(0, 2).join(" · ")}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Compact Journey Timeline */}
              <div className="bg-white rounded-card border border-border p-5 shadow-card">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-bold text-navy">Journey status</h3>
                  <button
                    type="button"
                    onClick={() => setJourneyOpen(true)}
                    className="text-xs font-semibold text-info-700 hover:underline"
                  >
                    All 10 stages
                  </button>
                </div>
                <JourneyTimeline currentStage={activeRequest.stage} compact />
              </div>

              {/* Actions */}
              <div className="bg-white rounded-card border border-border p-4 shadow-card flex flex-col gap-2">
                {activeRequest.stage !== "cancelled" &&
                  activeRequest.stage !== "handover_completed" && (
                    <Button
                      variant="danger-outline"
                      fullWidth
                      onClick={() => setCancelOpen(true)}
                    >
                      Cancel request
                    </Button>
                  )}
                {(activeRequest.stage === "cancelled" ||
                  activeRequest.stage === "handover_completed") && (
                  <Button variant="emergency" fullWidth onClick={() => setTab("book")}>
                    Start a new request
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "tracking" && mode === "live" && !activeRequest && liveRequests.length === 0 && (
        <div className="max-w-3xl mx-auto space-y-4">
          <EmptyState
            title="No active request"
            description="You have no active emergency request to track."
            action={
              <div className="flex flex-wrap gap-2 justify-center">
                <Button variant="primary" size="sm" onClick={() => setTab("book")}>
                  Book ambulance
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setTab("requests")}>
                  My Requests
                </Button>
              </div>
            }
          />
        </div>
      )}

      {/* REQUEST HISTORY VIEW */}
      {tab === "requests" && (
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-navy">My Requests</h2>
              <p className="text-sm text-ink-secondary">
                {mode === "live"
                  ? "Your emergency requests from the backend."
                  : "Your simulated demo requests."}
              </p>
            </div>
            <Button variant="emergency" size="sm" onClick={() => setTab("book")}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New request
            </Button>
          </div>

          {/* LIVE MODE: backend requests with loading/error/empty states */}
          {mode === "live" && (
            <div className="space-y-3">
              {liveRequestsLoading && (
                <>
                  <p className="text-sm text-ink-muted">Loading your requests…</p>
                  <div className="h-10 w-full rounded-xl bg-surface-app/30 animate-pulse mb-2"/>
                </>
              )}
              {!liveRequestsLoading && liveRequestsError && (
                <AlertBanner
                  tone="error"
                  title="Could not load requests"
                  description={liveRequestsError}
                  action={
                    <Button variant="secondary" size="sm" onClick={() => loadLiveRequests()}>
                      Retry
                    </Button>
                  }
                />
              )}
              {!liveRequestsLoading && !liveRequestsError && liveRequests.length === 0 && (
                <EmptyState
                  title="No requests yet"
                  description="You have no emergency requests. Book an ambulance to get started."
                  action={
                    <Button variant="primary" size="sm" onClick={() => setTab("book")}>
                      Book ambulance
                    </Button>
                  }
                />
              )}
              {!liveRequestsLoading && !liveRequestsError && liveRequests.length > 0 && (
                <div className="space-y-3">
                  {liveRequests.map((r) => (
                    <div
                      key={r.id}
                      className="bg-white rounded-card border border-border p-4 sm:p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-navy">
                            {r.id.slice(0, 8)}…
                          </span>
                          <PriorityBadge priority={r.priority} />
                          <StatusBadge
                            tone={
                              r.status === "pending"
                                ? "available"
                                : r.status === "cancelled"
                                  ? "offline"
                                  : "enroute"
                            }
                            label={r.status}
                          />
                        </div>
                        <p className="text-base font-bold text-navy">
                          {r.address_text ?? "Emergency request"}
                        </p>
                        <p className="text-xs text-ink-secondary flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {r.created_at}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedRequestId(r.id)
                          setTab("tracking")
                        }}
                      >
                        Track ambulance
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* DEMO MODE: demo requests with filters */}
          {mode === "demo" && (
            <>
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter requests">
                {(["all", "active", "completed", "cancelled"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="tab"
                    aria-selected={historyFilter === f}
                    onClick={() => setHistoryFilter(f)}
                    className={`min-h-[38px] px-4 rounded-full text-xs font-semibold capitalize border transition-colors ${
                      historyFilter === f
                        ? "bg-navy text-white border-navy"
                        : "bg-white text-ink-secondary border-border hover:text-navy"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              {filteredRequests.length === 0 ? (
                <EmptyState
                  title="No requests match this filter"
                  description="Try switching tabs or submit a new simulated emergency request."
                />
              ) : (
                <div className="space-y-3">
                  {filteredRequests.map((r) => (
                    <div
                      key={r.id}
                      className="bg-white rounded-card border border-border p-4 sm:p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-navy">{r.id}</span>
                          <PriorityBadge priority={r.priority} />
                          <StatusBadge {...stageToBadge(r.stage)} />
                        </div>
                        <p className="text-base font-bold text-navy">{r.category}</p>
                        <p className="text-xs text-ink-secondary flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {r.address} · <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{" "}
                          {r.submittedAt}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedRequestId(r.id)
                          setTab("tracking")
                        }}
                      >
                        {r.stage === "handover_completed" || r.stage === "cancelled"
                          ? "View summary"
                          : "Track ambulance"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* NOTIFICATIONS VIEW */}
      {tab === "notifications" && (
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-navy">Recent updates</h2>
              <p className="text-sm text-ink-secondary">
                Status changes for your emergency requests.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                markAllNotificationsRead("patient")
                showToast("Notifications cleared", "info")
              }}
            >
              Mark all read
            </Button>
          </div>

          <div className="bg-white rounded-card border border-border divide-y divide-border shadow-card">
            {patientNotifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-secondary">No updates yet.</div>
            ) : (
              patientNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 flex items-start gap-3 ${!n.read ? "bg-info-50/40" : ""}`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full mt-1.5 shrink-0 ${
                      n.tone === "success"
                        ? "bg-teal"
                        : n.tone === "warning"
                          ? "bg-warning"
                          : "bg-info"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-navy">{n.title}</p>
                      <span className="text-xs text-ink-muted tabular-nums shrink-0">{n.time}</span>
                    </div>
                    <p className="text-xs text-ink-secondary mt-0.5">{n.message}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PROFILE VIEW */}
      {tab === "profile" && (
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="bg-white rounded-card border border-border p-5 shadow-card flex items-center gap-4">
            <div className="h-14 w-14 rounded-full bg-navy text-white text-lg font-bold flex items-center justify-center shrink-0">
              {mode === "live" && user?.first_name
                ? user.first_name.charAt(0).toUpperCase()
                : "A"}
            </div>
            <div>
              <h2 className="text-xl font-bold text-navy">
                {mode === "live" && user?.first_name
                  ? `${user.first_name} ${user.last_name ?? ""}`.trim()
                  : "Alex Morgan"}
              </h2>
              <p className="text-sm text-ink-secondary">
                {mode === "live" && user?.email
                  ? user.email
                  : "alex.morgan@demo.local · (202) 555-0148"}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-card border border-border divide-y divide-border shadow-card">
            {[
              { label: "Personal information", desc: "Name and callback contact details" },
              { label: "Emergency contacts", desc: "Manage trusted contacts (Demo)" },
              { label: "Saved addresses", desc: "No saved addresses" },
              { label: "Notification preferences", desc: "SMS and in-app status updates" },
              { label: "Account security", desc: "Password and session settings" },
            ].map((row) => (
              <div
                key={row.label}
                className="p-4 flex items-center justify-between gap-3 hover:bg-surface-app"
              >
                <div>
                  <p className="text-sm font-semibold text-navy">{row.label}</p>
                  <p className="text-xs text-ink-secondary">{row.desc}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link
              href="/login"
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-control border border-border-strong bg-white text-sm font-semibold text-navy hover:bg-surface-app"
            >
              Switch workspace / Sign out
            </Link>
          </div>

          <div className="flex items-start gap-2 text-xs text-ink-muted pt-2">
            <ShieldCheck className="h-4 w-4 text-teal shrink-0" aria-hidden="true" />
            <span>
              {mode === "live"
                ? "Live profile using your authenticated account."
                : "Demo profile using fictional patient information."}
            </span>
          </div>
        </div>
      )}

      {/* Cancel Request Modal */}
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this request?"
        description="The dispatcher will be notified. An assigned crew may already be on the way. The request will remain visible with its final cancelled status."
        size="sm"
      >
        <div className="flex flex-col-reverse sm:flex-row gap-2.5">
          <Button variant="secondary" fullWidth onClick={() => setCancelOpen(false)}>
            Keep request
          </Button>
          <Button
            variant="emergency"
            fullWidth
            onClick={() => {
              if (activeRequest) {
                cancelRequest(activeRequest.id)
                showToast("Request cancelled", "warning", `${activeRequest.id} was marked cancelled.`)
              }
              setCancelOpen(false)
            }}
          >
            Yes, cancel request
          </Button>
        </div>
      </Modal>

      {/* Journey Progress Drawer/Modal */}
      <Modal
        open={journeyOpen}
        onClose={() => setJourneyOpen(false)}
        eyebrow={`${activeRequest?.id ?? ""} / Ambulance journey`}
        title="Journey progress"
        size="md"
      >
        {activeRequest && <JourneyTimeline currentStage={activeRequest.stage} />}
      </Modal>

      {/* Contact Driver Modal */}
      <Modal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        eyebrow="Contact and assistance"
        title={`${assignedAmbulance?.driverName ?? "Crew"} / ${assignedAmbulance?.callSign ?? "Unit"}`}
        description="This is a simulated request. No real phone call will be placed. If you need urgent help and cannot use LifeLink, call your local emergency number."
        size="sm"
      >
        <Button variant="primary" fullWidth onClick={() => setContactOpen(false)}>
          Back to tracking
        </Button>
      </Modal>
    </AppShell>
  )
}
