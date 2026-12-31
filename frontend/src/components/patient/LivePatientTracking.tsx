"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { RefreshCw } from "lucide-react"
import { getAccessToken } from "@/lib/auth"
import { createTopicSocket, type WsConnectionState, type WsAmbulanceUpdate } from "@/lib/ws-client"
import {
  fetchPatientRequests,
  fetchTrackingDispatch,
  fetchTrackingLocation,
  type TrackingRequest,
  type TrackingDispatch,
  type TrackingLocation,
  type WsLocationUpdate,
} from "@/lib/tracking-api"
import { StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { EmptyState } from "@/components/ui/EmptyState"

const JOURNEY_STATUS_LABELS: Record<string, string> = {
  assigned: "Assigned",
  enroute_scene: "En route to scene",
  on_scene: "On scene",
  transporting: "Transporting",
  at_hospital: "Arrived at hospital",
  closed: "Closed",
  cancelled: "Cancelled",
  pending: "Pending",
}

const TERMINAL_STATUSES = ["closed", "cancelled"]

export function LivePatientTracking() {
  const [requests, setRequests] = useState<TrackingRequest[]>([])
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null)
  const [dispatch, setDispatch] = useState<TrackingDispatch | null>(null)
  const [location, setLocation] = useState<TrackingLocation | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wsState, setWsState] = useState<WsConnectionState>("connecting")
  const [lastUpdate, setLastUpdate] = useState<string | null>(null)
  const socketRef = useRef<{ close: () => void; pause: () => void; resume: () => void } | null>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const loadRequests = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const data = await fetchPatientRequests()
      setRequests(data)
      setSelectedRequestId((currentId) => {
        if (currentId && data.some((request) => request.id === currentId)) return currentId
        const active = data.find((request) => !TERMINAL_STATUSES.includes(request.status))
        return active?.id ?? data[0]?.id ?? null
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load requests")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadRequests()
  }, [loadRequests])

  // Clear stale ambulance information immediately when the selected request changes.
  useEffect(() => {
    setDispatch(null)
    setLocation(null)
    setLastUpdate(null)
    if (!selectedRequestId) return

    let cancelled = false
    const loadDispatch = async () => {
      try {
        const nextDispatch = await fetchTrackingDispatch(selectedRequestId)
        if (cancelled) return
        setDispatch(nextDispatch)

        if (nextDispatch.ambulance_id) {
          const nextLocation = await fetchTrackingLocation(nextDispatch.ambulance_id)
          if (cancelled) return
          setLocation(nextLocation)
          setLastUpdate(nextLocation.location_updated_at)
        }
      } catch {
        if (cancelled) return
        // A request can exist before a dispatcher assigns an ambulance.
        setDispatch(null)
        setLocation(null)
      }
    }

    void loadDispatch()
    return () => {
      cancelled = true
    }
  }, [selectedRequestId])

  // Subscribe to ambulance location updates for the currently assigned ambulance.
  useEffect(() => {
    const token = getAccessToken()
    if (!token || !dispatch?.ambulance_id) {
      setWsState("offline")
      return
    }

    const ambulanceId = dispatch.ambulance_id
    const socket = createTopicSocket<WsLocationUpdate | WsAmbulanceUpdate>({
      topic: "ambulances",
      token,
      onMessage: (payload) => {
        if (!("location_lng" in payload) || !("location_lat" in payload)) return
        const update = payload as WsLocationUpdate
        if (update.ambulance_id !== ambulanceId) return

        setLocation({
          ambulance_id: update.ambulance_id,
          location_lng: update.location_lng,
          location_lat: update.location_lat,
          location_updated_at: update.timestamp,
          simulated: update.simulated ?? true,
          is_simulating: true,
        })
        setLastUpdate(update.timestamp)
        setDispatch((current) =>
          current ? { ...current, request_status: update.journey_status } : current,
        )
      },
      onStateChange: setWsState,
    })

    socketRef.current = socket
    return () => {
      socket.close()
      if (socketRef.current === socket) socketRef.current = null
    }
  }, [dispatch?.ambulance_id])

  // Polling remains as a fallback when WebSocket updates are unavailable.
  useEffect(() => {
    const ambulanceId = dispatch?.ambulance_id
    if (!ambulanceId) return

    let cancelled = false
    const poll = async () => {
      try {
        const nextLocation = await fetchTrackingLocation(ambulanceId)
        if (cancelled) return
        setLocation(nextLocation)
        setLastUpdate(nextLocation.location_updated_at)
      } catch {
        // Keep the last known location if a polling request temporarily fails.
      }
    }

    void poll()
    pollIntervalRef.current = setInterval(() => void poll(), 5000)
    return () => {
      cancelled = true
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
    }
  }, [dispatch?.ambulance_id])

  const selectedRequest = requests.find((request) => request.id === selectedRequestId)

  if (loading) {
    return <p className="text-xs text-ink-muted">Loading tracking data...</p>
  }

  if (error) {
    return (
      <div className="space-y-3">
        <AlertBanner tone="warning" title="Unable to load tracking" description={error} />
        <button
          type="button"
          onClick={() => void loadRequests(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm font-semibold text-navy hover:bg-surface-app disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Try again
        </button>
      </div>
    )
  }

  if (requests.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState
          title="No active requests"
          description="You have no emergency requests. Submit a new request to track an ambulance."
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadRequests(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm font-semibold text-navy hover:bg-surface-app disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh requests
          </button>
        </div>
      </div>
    )
  }

  const isTerminal = selectedRequest ? TERMINAL_STATUSES.includes(selectedRequest.status) : false
  const hasDispatch = dispatch !== null
  const hasLocation =
    location !== null && location.location_lng !== null && location.location_lat !== null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-navy">Live Patient Tracking (M4)</h2>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
              wsState === "connected"
                ? "bg-teal-50 text-teal-700"
                : wsState === "reconnecting"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-slate-100 text-slate-600"
            }`}
          >
            {wsState === "connected" ? "Live" : wsState === "reconnecting" ? "Reconnecting..." : "Offline"}
          </span>
          <button
            type="button"
            onClick={() => void loadRequests(true)}
            disabled={refreshing}
            aria-label="Refresh tracking requests"
            title="Refresh requests"
            className="inline-flex h-8 w-8 items-center justify-center rounded-control border border-border text-ink-secondary hover:bg-surface-app disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {requests.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {requests.map((request) => (
            <button
              key={request.id}
              type="button"
              onClick={() => setSelectedRequestId(request.id)}
              className={`text-xs px-3 py-1.5 rounded-full border ${
                selectedRequestId === request.id
                  ? "bg-navy text-white border-navy"
                  : "bg-white text-ink-secondary border-border hover:text-navy"
              }`}
            >
              {request.id.slice(0, 8)}… · {request.status}
            </button>
          ))}
        </div>
      )}

      {selectedRequest && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-xs font-bold text-ink-muted">REQUEST {selectedRequest.id}</p>
              <StatusBadge
                tone={
                  selectedRequest.status === "pending" || selectedRequest.status === "assigned"
                    ? "available"
                    : selectedRequest.status === "cancelled"
                      ? "offline"
                      : "enroute"
                }
                label={JOURNEY_STATUS_LABELS[selectedRequest.status] ?? selectedRequest.status}
              />
            </div>

            <div>
              <h3 className="text-lg font-bold text-navy">
                {JOURNEY_STATUS_LABELS[selectedRequest.status] ?? selectedRequest.status}
              </h3>
              <p className="text-sm text-ink-secondary mt-1">Priority: {selectedRequest.priority}</p>
            </div>

            {selectedRequest.address_text && (
              <p className="text-sm flex items-start gap-1">
                <span className="font-semibold text-navy">Pickup:</span>
                <span className="text-ink-secondary">{selectedRequest.address_text}</span>
              </p>
            )}

            {!hasDispatch && !isTerminal && (
              <AlertBanner
                tone="info"
                title="Waiting for assignment"
                description="No ambulance has been assigned yet. A dispatcher is reviewing your request."
              />
            )}

            {isTerminal && (
              <AlertBanner
                tone={selectedRequest.status === "cancelled" ? "warning" : "success"}
                title={selectedRequest.status === "cancelled" ? "Request cancelled" : "Request completed"}
                description={
                  selectedRequest.status === "cancelled"
                    ? "This request has been cancelled."
                    : "This emergency request has been completed."
                }
              />
            )}

            {dispatch && (
              <div className="text-sm space-y-1 pt-2 border-t border-border">
                <p>
                  <span className="font-semibold text-navy">Ambulance:</span>{" "}
                  <span className="text-ink-secondary">
                    {dispatch.ambulance_call_sign ?? dispatch.ambulance_id}
                  </span>
                </p>
                <p>
                  <span className="font-semibold text-navy">Journey:</span>{" "}
                  <span className="text-ink-secondary">
                    {JOURNEY_STATUS_LABELS[dispatch.request_status] ?? dispatch.request_status}
                  </span>
                </p>
              </div>
            )}
          </div>

          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">
            <h3 className="text-sm font-bold text-navy">Ambulance Location</h3>
            {hasLocation ? (
              <div className="text-xs text-ink-secondary space-y-1">
                <p>
                  <span className="font-semibold text-navy">Longitude:</span>{" "}
                  {location.location_lng!.toFixed(6)}
                </p>
                <p>
                  <span className="font-semibold text-navy">Latitude:</span>{" "}
                  {location.location_lat!.toFixed(6)}
                </p>
                <p>
                  <span className="font-semibold text-navy">Last updated:</span> {lastUpdate ?? "N/A"}
                </p>
                <p>
                  <span className="font-semibold text-navy">Simulating:</span>{" "}
                  {location.is_simulating ? "Yes" : "No"}
                </p>
                <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-2">
                  SIMULATED GPS — backend-controlled movement, not real vehicle tracking
                </div>
                {dispatch && (
                  <div className="text-[11px] text-ink-muted mt-1">
                    ESTIMATED ETA — based on simulated speed, not real traffic
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                {hasDispatch ? "Waiting for location data..." : "No ambulance assigned yet."}
              </p>
            )}

            {wsState !== "connected" && hasDispatch && (
              <AlertBanner
                tone="warning"
                title="Live connection unavailable"
                description="Live updates may be delayed. The page is checking for location updates automatically."
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
