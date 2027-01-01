"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { apiFetch } from "@/lib/api"
import { getAccessToken } from "@/lib/auth"
import { createTopicSocket, type WsConnectionState, type WsAmbulanceUpdate } from "@/lib/ws-client"
import { fetchPatientRequests, fetchTrackingDispatch, fetchTrackingLocation, fetchActiveDispatches, type TrackingRequest, type TrackingDispatch, type TrackingLocation, type WsLocationUpdate } from "@/lib/tracking-api"
import { Button } from "@/components/ui/Button"
import { StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { EmptyState } from "@/components/ui/EmptyState"
import PuneRequestMapDynamic from "@/components/ui/PuneRequestMapDynamic"
import type { DemoAmbulance, DemoEmergencyRequest, DemoHospital } from "@/lib/mock-data"

// ============================================================
// ETA formatting: per-second tick between WS ticks, or from WS eta_min
// ============================================================

function formatETA(etaMin: number | null, secondsSinceLastTick: number): string {
  if (etaMin != null) {
    const totalMin = Math.max(0, etaMin - Math.floor(secondsSinceLastTick / 60))
    if (totalMin <= 0) return "Arriving"
    const min = totalMin.toString()
    const sec = Math.floor(60 * (etaMin - totalMin)).toString().padStart(2, "0")
    return `~${min}:${sec} away`
  }
  // No eta available
  if (etaMin == null) return "Arriving"
  const remaining = Math.max(0, etaMin - Math.floor(secondsSinceLastTick / 60))
  if (remaining <= 0) return "Arriving"
  const min = remaining.toString()
  const sec = Math.floor(60 * (etaMin! - remaining)).toString().padStart(2, "0")
  return `~${min}:${sec} away`
}

function journeyStatusForRequest(status: string): string {
  switch (status) {
    case "pending": return "Assigned"
    case "assigned": return "En route to pickup"
    case "enroute_scene": return "Arriving"
    case "on_scene": return "En route to hospital"
    case "transporting": return "At hospital"
    case "at_hospital": return "Arrived"
    case "closed": return "Completed"
    case "cancelled": return "Cancelled"
    default: return "Assigned"
  }
}

// Type for the combined ambulance state from live WS or dispatch
interface CombinedAmbulanceState {
  ambulance_id: string
  location_lng: number
  location_lat: number
  call_sign: string
  driver_name: string
  ambulance_number: string
  stage: string
  eta_min: number | null
  route_coords?: [number, number][]
  pickup_lng?: number
  pickup_lat?: number
}

// Parse dispatch to combined state with fallback values
function parseDispatchToCombined(dispatch: TrackingDispatch | null): CombinedAmbulanceState {
  if (!dispatch) {
    throw new Error("Dispatch is null")
  }
  return {
    ambulance_id: dispatch.ambulance_id,
    location_lng: dispatch.ambulance_location_lng ?? 0,
    location_lat: dispatch.ambulance_location_lat ?? 0,
    call_sign: dispatch.ambulance_call_sign ?? dispatch.ambulance_id?.slice(0, 6) ?? "Crew",
    driver_name: dispatch.ambulance_call_sign ?? dispatch.ambulance_id?.slice(0, 6) ?? "Crew",
    ambulance_number: dispatch.ambulance_vehicle_id ?? dispatch.ambulance_id?.slice(0, 6) ?? "—",
    stage: dispatch.request_status ?? "enroute_pickup",
    eta_min: dispatch.eta_min ?? null,
  }
}

// ============================================================
// Component
// ============================================================

export function LivePatientTracking() {
  const [requests, setRequests] = useState<TrackingRequest[]>([])
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null)
  const [dispatch, setDispatch] = useState<TrackingDispatch | null>(null)
  const [location, setLocation] = useState<TrackingLocation | null>(null)
  const [liveAmbulance, setLiveAmbulance] = useState<CombinedAmbulanceState | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [wsState, setWsState] = useState<WsConnectionState>("connecting")
  const [lastUpdate, setLastUpdate] = useState<string | null>(null)
  const [isStale, setIsStale] = useState(false)
  const [hospitalInfo, setHospitalInfo] = useState<DemoHospital | null>(null)
  const [recenterKey, setRecenterKey] = useState(0)
  const [connectionDeadCount, setConnectionDeadCount] = useState(0)
  const [showConnectionError, setShowConnectionError] = useState(false)
  const socketRef = useRef<{ close: () => void; pause: () => void; resume: () => void } | null>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const staleCheckRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const wsConnectTimeRef = useRef<Date | null>(null)
  const lastWsMessageTimeRef = useRef<Date | null>(null)
  const etaTickRef = useRef<number>(0)
  const lastSuccessfulUpdateRef = useRef<Date | null>(null)

  // -----------------------------------------------------------------
  // Load requests
  // -----------------------------------------------------------------
  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPatientRequests()
      setRequests(data)
      const active = data.find((r) => ![ "closed", "cancelled" ].includes(r.status))
      if (active) {
        setSelectedRequestId(active.id)
      } else if (data.length > 0) {
        setSelectedRequestId(data[0].id)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load requests")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRequests()
  }, [loadRequests])

  // -----------------------------------------------------------------
  // Load dispatch + hospital when selected request changes
  // -----------------------------------------------------------------
  useEffect(() => {
    if (!selectedRequestId) return

    const loadDispatch = async () => {
      try {
        const d = await fetchTrackingDispatch(selectedRequestId)
        setDispatch(d)
        if (d.hospital_id) {
          try {
            const hosp = await apiFetch<{ id: string; name: string }>(`/api/v1/hospitals/${d.hospital_id}`)
            if (hosp) {
              setHospitalInfo({
                id: hosp.id,
                name: hosp.name,
                shortName: hosp.name.split(" ")[0],
                department: "Emergency department",
                district: "",
                traumaLevel: 1,
                diversionStatus: "accepting",
                totalBeds: 0,
                occupiedBeds: 0,
                edAvailable: 0,
                icuAvailable: 0,
                capabilities: [],
                contactPhone: "",
                updatedAt: "",
                point: { x: 755, y: 185 },
              })
            }
          } catch {
            setHospitalInfo(null)
          }
        } else {
          setHospitalInfo(null)
        }
      } catch {
        setDispatch(null)
        setLocation(null)
        setHospitalInfo(null)
      }
    }

    loadDispatch()
  }, [selectedRequestId])

  // -----------------------------------------------------------------
  // WebSocket connection
  // -----------------------------------------------------------------
  useEffect(() => {
    const token = getAccessToken()
    if (!token) return

    const socket = createTopicSocket<WsLocationUpdate | WsAmbulanceUpdate>({
      topic: "ambulances",
      token,
      onMessage: (payload) => {
        if ("location_lng" in payload && "location_lat" in payload) {
          const update = payload as WsLocationUpdate
          // Match by request_id or ambulance_id to update live ambulance state
          const reqMatch =
            (selectedRequestId && update.request_id && update.request_id === selectedRequestId) ||
            (dispatch && update.ambulance_id === dispatch.ambulance_id)
          if (reqMatch) {
            // Parse the update into our combined state
            const combined: CombinedAmbulanceState = {
              ambulance_id: update.ambulance_id,
              location_lng: update.location_lng,
              location_lat: update.location_lat,
              call_sign: update.call_sign ?? "Crew",
              driver_name: update.call_sign ?? "Crew",
              ambulance_number: update.ambulance_number ?? update.vehicle_id ?? update.call_sign ?? "—",
              stage: update.journey_status ?? "enroute_pickup",
              eta_min: update.eta_min ?? null,
              route_coords: update.route_coords ?? undefined,
              pickup_lng: update.pickup_lng ?? undefined,
              pickup_lat: update.pickup_lat ?? undefined,
            }
            setLiveAmbulance(combined)
            setRecenterKey((k) => k + 1) // trigger map panTo / marker move
            setLastUpdate(update.timestamp)
            setDispatch((prev) => (prev ? { ...prev, request_status: update.journey_status } : prev))
            lastWsMessageTimeRef.current = new Date()
            // Reset dead-count on new message
            setConnectionDeadCount(0)
            lastSuccessfulUpdateRef.current = new Date()
            setShowConnectionError(false)
          } else {
            // Message not for this request/ambulance — count dead connections only when not connected
            if (wsState !== "connected") {
              setConnectionDeadCount((c) => c + 1)
            }
          }
        }
      },
      onStateChange: setWsState,
    })

    socketRef.current = socket
    wsConnectTimeRef.current = new Date()
    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [selectedRequestId, dispatch?.ambulance_id, liveAmbulance])

  // -----------------------------------------------------------------
  // Polling fallback (every 3s)
  // -----------------------------------------------------------------
  useEffect(() => {
    if (!dispatch?.ambulance_id) return

    const poll = async () => {
      try {
        const loc = await fetchTrackingLocation(dispatch.ambulance_id)
        setLocation(loc)
        setLastUpdate(loc.location_updated_at)
        lastWsMessageTimeRef.current = new Date()
        setConnectionDeadCount(0)
        lastSuccessfulUpdateRef.current = new Date()
        setShowConnectionError(false)
      } catch {
        // Ignore polling errors
      }
    }

    poll() // immediate first poll
    pollIntervalRef.current = setInterval(poll, 3000)
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
    }
  }, [dispatch?.ambulance_id])

  // -----------------------------------------------------------------
  // Stale check: only mark stale if no WS or polling update for >10s
  // -----------------------------------------------------------------
  useEffect(() => {
    const now = Date.now()
    const wsStale = wsConnectTimeRef.current && now - wsConnectTimeRef.current.getTime() > 10000
    const lastMsgStale = lastWsMessageTimeRef.current && now - lastWsMessageTimeRef.current.getTime() > 10000
    // Only mark stale if no successful update in last 10s
    setIsStale(!!(lastMsgStale || wsStale))
  }, [wsState])

  // -----------------------------------------------------------------
  // EMA/tick timer for countdown
  // -----------------------------------------------------------------
  useEffect(() => {
    etaTickRef.current = Date.now()
    const tick = setInterval(() => {
      setIsStale(false) // recompute stale
    }, 1000)
    return () => clearInterval(tick)
  }, [])

  const selectedRequest = requests.find((r) => r.id === selectedRequestId)

  // Define journeyStage from selectedRequest status
  const journeyStage = journeyStatusForRequest(selectedRequest?.status ?? "pending")

  // -----------------------------------------------------------------
  // Derived: assignedAmbulance single source of truth
  // -----------------------------------------------------------------
  // Prefer live WS data; fall back to dispatch record
  let assignedAmbulance: CombinedAmbulanceState | null = null
  if (liveAmbulance) {
    assignedAmbulance = liveAmbulance
  } else if (dispatch) {
    assignedAmbulance = parseDispatchToCombined(dispatch)
  }

  // -----------------------------------------------------------------
  // If we have an active request with assignment, never show "Waiting for assignment"
  // -----------------------------------------------------------------
  const isTerminal = selectedRequest && [ "closed", "cancelled" ].includes(selectedRequest.status)
  const hasDispatch = dispatch !== null
  const hasLocation = location !== null && location.location_lng !== null && location.location_lat !== null

  // -----------------------------------------------------------------
  // Map data: route points from dispatch or backend
  // -----------------------------------------------------------------
  const mapAmbulances: DemoAmbulance[] = []
  const mapRequests: DemoEmergencyRequest[] = []
  const mapHospitals: DemoHospital[] = []

  // Build route points: ambulance -> pickup, then pickup -> hospital if available
  const routePoints: { lat: number; lng: number }[] = []

  // Prefer route_coords from live WS update
  if (liveAmbulance?.route_coords && liveAmbulance.route_coords.length >= 2) {
    for (const coord of liveAmbulance.route_coords) {
      routePoints.push({ lat: coord[1], lng: coord[0] })
    }
    // Snap last point to exact pickup coords from WS if available
    if (liveAmbulance.pickup_lat != null && liveAmbulance.pickup_lng != null) {
      const last = routePoints[routePoints.length - 1]
      if (last) {
        routePoints[routePoints.length - 1] = { lat: liveAmbulance.pickup_lat, lng: liveAmbulance.pickup_lng }
      }
    }
  } else if (dispatch && dispatch.request_location_lat != null && dispatch.request_location_lng != null) {
    const pickupLat = dispatch.request_location_lat
    const pickupLng = dispatch.request_location_lng

    // Ambulance pickup route
    if (liveAmbulance && liveAmbulance.location_lat != null && liveAmbulance.location_lng != null) {
      routePoints.push({ lat: liveAmbulance.location_lat, lng: liveAmbulance.location_lng })
    }
    routePoints.push({ lat: pickupLat, lng: pickupLng })

    // Pickup -> hospital route if hospital location available
    if (hospitalInfo?.lat != null && hospitalInfo?.lng != null) {
      routePoints.push({ lat: hospitalInfo.lat, lng: hospitalInfo.lng })
    }
  } else if (liveAmbulance && liveAmbulance.location_lat != null && liveAmbulance.location_lng != null) {
    // No dispatch yet but live data exists — show ambulance moving toward pickup approx
    routePoints.push({ lat: liveAmbulance.location_lat, lng: liveAmbulance.location_lng })
  }

  // Add ambulance to map if we have live or dispatch data
  if (hasDispatch || liveAmbulance) {
    const ambX = liveAmbulance ? Math.round(liveAmbulance.location_lng * 10 + 500) : 500
    const ambY = liveAmbulance ? Math.round(liveAmbulance.location_lat * 10 + 320) : 320
    mapAmbulances.push({
      id: liveAmbulance?.ambulance_id ?? dispatch?.ambulance_id ?? "",
      callSign: liveAmbulance?.call_sign ?? dispatch?.ambulance_call_sign ?? dispatch?.ambulance_id?.slice(0, 6) ?? "",
      registration: "",
      vehicleId: "",
      type: "Advanced life support",
      shortType: "ALS",
      status: (liveAmbulance?.stage ?? dispatch?.request_status ?? "enroute") as any,
      driverName: liveAmbulance?.call_sign ?? dispatch?.ambulance_call_sign ?? "Crew",
      crewCount: 2,
      baseStation: "",
      capabilities: [],
      point: { x: ambX, y: ambY },
      updatedAt: lastUpdate ?? "",
    })
  }

  if (selectedRequest) {
    const pickupX = dispatch?.request_location_lng != null ? Math.round(dispatch.request_location_lng * 10 + 500) : 500
    const pickupY = dispatch?.request_location_lat != null ? Math.round(dispatch.request_location_lat * 10 + 320) : 356
    mapRequests.push({
      id: selectedRequest.id,
      patientName: "",
      contactPhone: "",
      category: selectedRequest.address_text ?? "Emergency",
      priority: selectedRequest.priority as "critical" | "high" | "standard",
      patientCount: 1,
      address: selectedRequest.address_text ?? "",
      district: "",
      point: { x: pickupX, y: pickupY },
      stage: journeyStatusForRequest(selectedRequest.status) as any,
      submittedAt: selectedRequest.created_at ?? "",
      updatedAt: selectedRequest.updated_at ?? "",
      timeline: [],
    })
  }

  // Add hospital marker when available
  if (hospitalInfo) {
    mapHospitals.push(hospitalInfo)
  }

  // -----------------------------------------------------------------
  // ETA countdown logic
  // -----------------------------------------------------------------
  const secondsSinceLastTick = Math.floor((Date.now() - etaTickRef.current) / 1000)
  const etaDisplay = assignedAmbulance?.eta_min != null ? formatETA(assignedAmbulance.eta_min, secondsSinceLastTick) : "Arriving"

  // ============================================================
  // Return
  // ============================================================
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-navy">Live Patient Tracking</h2>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded-full ${`
              wsState === "connected"
                ? "bg-teal-50 text-teal-700"
                : wsState === "reconnecting"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-slate-100 text-slate-600"
            `}`}
          >
            {wsState === "connected" ? "Live" : wsState === "reconnecting" ? "Reconnecting..." : "Offline"}
          </span>
        </div>
      </div>

      {/* Request selector */}
      {requests.length > 1 && (
        <div className="mb-3">
          <label className="text-sm text-ink-secondary mb-1">Select request:</label>
          <select
            value={selectedRequestId ?? ""}
            onChange={(e) => setSelectedRequestId(e.target.value || null)}
            className="border rounded w-48 px-2 py-1"
          >
            <option value="">All requests</option>
            {requests.map((r) => (
              <option key={r.id} value={r.id}>
                {r.address_text ?? `Request ${r.id.slice(0, 6)}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Active request banner */}
      {!isTerminal && hasDispatch && (
        <div className="bg-teal-50 border-l-4 border-teal-600 p-3 rounded mb-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-navy">
              Active request: {selectedRequest?.address_text ?? "—"}
            </span>
            <StatusBadge       tone="assigned" label="Assigned" />
          </div>
        </div>
      )}

      {/* Map section */}
      <div className="rounded-card border border-border p-4 shadow-card">
        <PuneRequestMapDynamic
          mode="tracking"
          pickupLocation={liveAmbulance?.pickup_lat != null && liveAmbulance?.pickup_lng != null ? { lat: liveAmbulance.pickup_lat, lng: liveAmbulance.pickup_lng } : (hasLocation ? { lat: location.location_lat ?? 0, lng: location.location_lng ?? 0 } : (dispatch?.request_location_lat != null && dispatch?.request_location_lng != null ? { lat: dispatch.request_location_lat, lng: dispatch.request_location_lng } : null))}
          ambulanceLocation={liveAmbulance ? { lat: liveAmbulance.location_lat, lng: liveAmbulance.location_lng } : null}
          hospitalLocation={hospitalInfo?.lat != null && hospitalInfo?.lng != null ? { lat: hospitalInfo.lat, lng: hospitalInfo.lng } : null}
          routePoints={routePoints}
        />
      </div>

      {/* Status card - always shows when active request exists */}
      {!isTerminal && (
        <div className="rounded-card border border-border bg-surface-app p-4 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Status</p>
              <p className="text-sm font-bold text-navy mt-0.5">
                {journeyStatusForRequest(selectedRequest?.status ?? "pending")}
              </p>
              {liveAmbulance && (
                <p className="text-xs text-ink-secondary mt-1">
                  Driver: {liveAmbulance.driver_name || "Crew"} · Ambulance: {liveAmbulance.ambulance_number || "—"} · ETA: {etaDisplay}
                </p>
              )}
            </div>
            <div className="text-right">
              {hospitalInfo && (
                <p className="text-sm font-bold text-navy mt-0.5">
                  Destination: {hospitalInfo.name}
                </p>
              )}
              {liveAmbulance && (
                <p className="text-sm font-bold text-navy mt-0.5">
                  Arriving ~{new Date(Date.now() + (assignedAmbulance?.eta_min ?? 0) * 60000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {(assignedAmbulance?.eta_min ?? 0)} min away
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Empty state only when NO active request */}
      {requests.length === 0 && (
        <EmptyState
          title="No active request"
          description="You have no emergency requests. Submit a new request to track an ambulance."
        />
      )}

      {/* Connection status */}
      {wsState === "offline" && (
        <AlertBanner tone="warning" title="Connection lost" description="WebSocket connection lost. Showing polling fallback. Reconnecting..." />
      )}

      {/* Connection error banner - only if no updates for >10s and not stale */}
      {showConnectionError && !isStale && wsState !== "connected" && (
        <AlertBanner tone="error" title="Connection error" description="Updates not received for >10s. Check network or refresh." />
      )}

      {/* Timeline */}
      {selectedRequest && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-ink-muted mb-2">Journey Timeline</h3>
          <div className="space-y-1">
            {journeyStage === "received" && (
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-surface-app/50 text-xs text-ink-secondary">
                <span>Received</span>
              </div>
            )}
            {journeyStage === "assigned" && (
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-surface-app/50 text-xs text-ink-secondary">
                <span>Assigned</span>
              </div>
            )}
            {journeyStage === "enroute_pickup" && (
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-surface-app/50 text-xs text-ink-secondary">
                <span>En route to pickup</span>
              </div>
            )}
            {journeyStage === "arrived_pickup" && (
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-teal-100 text-xs text-teal-800">
                <span>Arrived at pickup</span>
              </div>
            )}
            {journeyStage === "enroute_hospital" && (
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-surface-app/50 text-xs text-ink-secondary">
                <span>En route to hospital</span>
              </div>
            )}
            {journeyStage === "arrived_hospital" && (
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-green-100 text-xs text-green-800">
                <span>Arrived at hospital</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}