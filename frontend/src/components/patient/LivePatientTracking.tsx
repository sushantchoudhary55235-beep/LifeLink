"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { apiFetch } from "@/lib/api"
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
import { Button } from "@/components/ui/Button"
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

export function LivePatientTracking() {
  const [requests, setRequests] = useState<TrackingRequest[]>([])
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null)
  const [dispatch, setDispatch] = useState<TrackingDispatch | null>(null)
  const [location, setLocation] = useState<TrackingLocation | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [wsState, setWsState] = useState<WsConnectionState>("connecting")
  const [lastUpdate, setLastUpdate] = useState<string | null>(null)
  const socketRef = useRef<{ close: () => void; pause: () => void; resume: () => void } | null>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPatientRequests()
      setRequests(data)
      // Select the first active request
      const active = data.find(
        (r) => !["closed", "cancelled"].includes(r.status)
      )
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

  // Load dispatch and location when request changes
  useEffect(() => {
    if (!selectedRequestId) return

    const loadDispatch = async () => {
      try {
        const d = await fetchTrackingDispatch(selectedRequestId)
        setDispatch(d)
        if (d.ambulance_id) {
          const loc = await fetchTrackingLocation(d.ambulance_id)
          setLocation(loc)
          setLastUpdate(loc.location_updated_at)
        }
      } catch {
        // No dispatch yet - that's okay
        setDispatch(null)
        setLocation(null)
      }
    }

    loadDispatch()
  }, [selectedRequestId])

  // WebSocket connection
  useEffect(() => {
    const token = getAccessToken()
    if (!token) return

    const socket = createTopicSocket<WsLocationUpdate | WsAmbulanceUpdate>({
      topic: "ambulances",
      token,
      onMessage: (payload) => {
        if ("location_lng" in payload && "location_lat" in payload) {
          const update = payload as WsLocationUpdate
          // Only process updates for our assigned ambulance
          if (dispatch && update.ambulance_id === dispatch.ambulance_id) {
            setLocation((prev) => ({
              ambulance_id: update.ambulance_id,
              location_lng: update.location_lng,
              location_lat: update.location_lat,
              location_updated_at: update.timestamp,
              simulated: update.simulated ?? true,
              is_simulating: true,
            }))
            setLastUpdate(update.timestamp)
            // Update dispatch journey status
            setDispatch((prev) =>
              prev ? { ...prev, request_status: update.journey_status } : prev
            )
          }
        }
      },
      onStateChange: setWsState,
    })

    socketRef.current = socket
    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [dispatch?.ambulance_id])

  // Polling fallback
  useEffect(() => {
    if (!dispatch?.ambulance_id) return

    const poll = async () => {
      try {
        const loc = await fetchTrackingLocation(dispatch.ambulance_id)
        setLocation(loc)
        setLastUpdate(loc.location_updated_at)
      } catch {
        // Ignore polling errors
      }
    }

    pollIntervalRef.current = setInterval(poll, 3000)
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
    }
  }, [dispatch?.ambulance_id])

  const selectedRequest = requests.find((r) => r.id === selectedRequestId)

  if (loading) {
    return <p className="text-xs text-ink-muted">Loading tracking data...</p>
  }

  if (error) {
    return <AlertBanner tone="warning" title="Error" description={error} />
  }

  if (requests.length === 0) {
    return (
      <EmptyState
        title="No active requests"
        description="You have no emergency requests. Submit a new request to track an ambulance."
      />
    )
  }

  const isTerminal = selectedRequest && ["closed", "cancelled"].includes(selectedRequest.status)
  const hasDispatch = dispatch !== null
  const hasLocation = location !== null && location.location_lng !== null && location.location_lat !== null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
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
        </div>
      </div>

      {/* Request selector */}
      {requests.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {requests.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRequestId(r.id)}
              className={`text-xs px-3 py-1.5 rounded-full border ${
                selectedRequestId === r.id
                  ? "bg-navy text-white border-navy"
                  : "bg-white text-ink-secondary border-border hover:text-navy"
              }`}
            >
              {r.id.slice(0, 8)}… · {r.status}
            </button>
          ))}
        </div>
      )}

      {selectedRequest && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Status panel */}
          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs font-bold text-ink-muted">
                REQUEST {selectedRequest.id}
              </p>
              <StatusBadge
                tone={
                  selectedRequest.status === "pending"
                    ? "available"
                    : selectedRequest.status === "assigned"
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
              <p className="text-sm text-ink-secondary mt-1">
                Priority: {selectedRequest.priority}
              </p>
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
                  <span className="text-ink-secondary">{dispatch.ambulance_call_sign ?? dispatch.ambulance_id}</span>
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

          {/* Location panel */}
          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">
            <h3 className="text-sm font-bold text-navy">Ambulance Location</h3>
            {hasLocation ? (
              <div className="text-xs text-ink-secondary space-y-1">
                <p>
                  <span className="font-semibold text-navy">Longitude:</span>{" "}
                  {location!.location_lng!.toFixed(6)}
                </p>
                <p>
                  <span className="font-semibold text-navy">Latitude:</span>{" "}
                  {location!.location_lat!.toFixed(6)}
                </p>
                <p>
                  <span className="font-semibold text-navy">Last updated:</span>{" "}
                  {lastUpdate ?? "N/A"}
                </p>
                <p>
                  <span className="font-semibold text-navy">Simulating:</span>{" "}
                  {location!.is_simulating ? "Yes" : "No"}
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

            {wsState !== "connected" && (
              <AlertBanner
                tone="warning"
                title="Connection lost"
                description="Live updates paused. Using polling fallback. Reconnecting..."
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}