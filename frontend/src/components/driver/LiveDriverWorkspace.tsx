"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  fetchDriverAssignments,
  acceptAssignment,
  updateJourneyStatus,
  declineAssignment,
  fetchAmbulanceLocation,
  publishDriverLocation,
  type DriverAssignment,
} from "@/lib/driver-api"
import { requestRealGpsPermission, watchRealGps, clearRealGpsWatch } from "@/lib/real-gps"
import { getAccessToken } from "@/lib/auth"
import { createTopicSocket, type WsConnectionState, type WsAmbulanceUpdate } from "@/lib/ws-client"
import { Button } from "@/components/ui/Button"
import { StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { EmptyState } from "@/components/ui/EmptyState"

interface WsLocationUpdate {
  type?: string
  ambulance_id: string
  request_id?: string
  location_lng: number
  location_lat: number
  timestamp: string
  journey_status?: string
  simulated?: boolean
}

export function LiveDriverWorkspace() {
  const [assignments, setAssignments] = useState<DriverAssignment[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [acting, setActing] = useState(false)
  const [location, setLocation] = useState<{
    lng: number | null
    lat: number | null
    updatedAt: string | null
    isSimulating: boolean
  } | null>(null)
  const [wsState, setWsState] = useState<WsConnectionState>("connecting")
  const [realGpsActive, setRealGpsActive] = useState(false)
  const [realGpsError, setRealGpsError] = useState<string | null>(null)
  const [realGpsStatus, setRealGpsStatus] = useState<string | null>(null)

  const socketRef = useRef<{ close: () => void; pause: () => void; resume: () => void } | null>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const realGpsWatchRef = useRef<number | null>(null)

  const loadAssignments = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchDriverAssignments()
      setAssignments(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load assignments")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAssignments()
  }, [loadAssignments])

  const ambulanceId = assignments.length > 0 ? assignments[0].ambulance_id : null

  // WebSocket updates for the assigned ambulance location
  useEffect(() => {
    const token = getAccessToken()
    if (!token || !ambulanceId) return

    const socket = createTopicSocket<WsLocationUpdate | WsAmbulanceUpdate>({
      topic: "ambulances",
      token,
      onMessage: (payload) => {
        if (
          "location_lng" in payload &&
          "location_lat" in payload &&
          "ambulance_id" in payload &&
          payload.ambulance_id === ambulanceId
        ) {
          const update = payload as WsLocationUpdate
          setLocation({
            lng: update.location_lng,
            lat: update.location_lat,
            updatedAt: update.timestamp,
            isSimulating: update.simulated ?? true,
          })
        }
      },
      onStateChange: setWsState,
    })

    socketRef.current = socket
    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [ambulanceId])

  // Polling fallback for persisted location
  useEffect(() => {
    if (!ambulanceId) return

    const poll = async () => {
      try {
        const loc = await fetchAmbulanceLocation(ambulanceId)
        setLocation({
          lng: loc.location_lng,
          lat: loc.location_lat,
          updatedAt: loc.location_updated_at,
          isSimulating: loc.is_simulating,
        })
      } catch {
        // Ignore polling errors
      }
    }

    poll()
    pollIntervalRef.current = setInterval(poll, 3000)
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
    }
  }, [ambulanceId])

  const handleAccept = useCallback(async (requestId: string) => {
    setActing(true)
    setError(null)
    setSuccess(null)
    try {
      const result = await acceptAssignment(requestId)
      setSuccess(result.message)
      await loadAssignments()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to accept")
    } finally {
      setActing(false)
    }
  }, [loadAssignments])

  const handleStatusUpdate = useCallback(
    async (requestId: string, newStatus: string) => {
      setActing(true)
      setError(null)
      setSuccess(null)
      try {
        const result = await updateJourneyStatus(requestId, newStatus)
        setSuccess(result.message)
        await loadAssignments()
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to update status")
      } finally {
        setActing(false)
      }
    },
    [loadAssignments]
  )

  const handleDecline = useCallback(async (requestId: string) => {
    setActing(true)
    setError(null)
    setSuccess(null)
    try {
      const result = await declineAssignment(requestId)
      setSuccess(result.message)
      await loadAssignments()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to decline")
    } finally {
      setActing(false)
    }
  }, [loadAssignments])

  const assignment = assignments.length > 0 ? assignments[0] : null

  const stopRealGps = useCallback(() => {
    clearRealGpsWatch(realGpsWatchRef.current)
    realGpsWatchRef.current = null
    setRealGpsActive(false)
    setRealGpsStatus("GPS tracking stopped.")
  }, [])

  const startRealGps = useCallback(async () => {
    setRealGpsError(null)
    setRealGpsStatus(null)
    if (!ambulanceId) {
      setRealGpsError("No ambulance assigned.")
      return
    }
    const granted = await requestRealGpsPermission()
    if (!granted) {
      setRealGpsError("Location permission denied or unavailable.")
      return
    }
    const watchId = watchRealGps(
      async (pos) => {
        try {
          await publishDriverLocation({ lng: pos.lng, lat: pos.lat, timestamp: pos.timestamp })
          setLocation({
            lng: pos.lng,
            lat: pos.lat,
            updatedAt: new Date(pos.timestamp).toISOString(),
            isSimulating: false,
          })
          setRealGpsStatus("REAL GPS — publishing live location")
        } catch (e) {
          setRealGpsError(e instanceof Error ? e.message : "Failed to publish location")
        }
      },
      (err) => {
        setRealGpsError(
          err.code === 1
            ? "Location permission denied."
            : err.code === 2
              ? "GPS position unavailable."
              : "GPS request timed out."
        )
        stopRealGps()
      }
    )
    if (watchId === null) {
      setRealGpsError("Geolocation is not supported by this browser.")
      return
    }
    realGpsWatchRef.current = watchId
    setRealGpsActive(true)
    setRealGpsStatus("REAL GPS — tracking started")
  }, [ambulanceId, stopRealGps])

  // Stop real GPS on unmount.
  useEffect(() => {
    return () => {
      clearRealGpsWatch(realGpsWatchRef.current)
      realGpsWatchRef.current = null
    }
  }, [])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-navy">Live Driver Workspace (M3)</h2>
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
            onClick={loadAssignments}
            className="text-xs font-semibold text-info-700 hover:underline"
          >
            Refresh
          </button>
        </div>
      </div>

      {wsState !== "connected" && ambulanceId && (
        <AlertBanner
          tone="warning"
          title="Connection lost"
          description="Live updates paused. Using polling fallback. Reconnecting..."
        />
      )}

      {error && <AlertBanner tone="warning" title="Error" description={error} />}
      {success && <AlertBanner tone="info" title="Success" description={success} />}

      {loading && assignments.length === 0 ? (
        <p className="text-xs text-ink-muted">Loading assignments...</p>
      ) : !assignment ? (
        <EmptyState
          title="No active assignment"
          description="No assignments found. Wait for a dispatcher to assign you."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Assignment details */}
          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs font-bold text-ink-muted">
                REQUEST {assignment.request_id}
              </p>
              <StatusBadge
                tone={
                  assignment.request_status === "assigned"
                    ? "available"
                    : assignment.request_status === "enroute_scene"
                      ? "enroute"
                      : "completed"
                }
                label={assignment.request_status}
              />
            </div>

            <div>
              <h3 className="text-xl font-bold text-navy">
                {assignment.chief_complaint ?? "Emergency"}
              </h3>
              <p className="text-sm text-ink-secondary mt-1">
                Priority: {assignment.priority}
              </p>
            </div>

            <div className="text-sm space-y-2">
              <p className="flex items-start gap-1">
                <span className="font-semibold text-navy">Pickup:</span>
                <span className="text-ink-secondary">
                  {assignment.address_text ?? "No address"}
                </span>
              </p>
              <p>
                <span className="font-semibold text-navy">Unit:</span>{" "}
                <span className="text-ink-secondary">
                  {assignment.ambulance_call_sign}
                </span>
              </p>
            </div>

            {/* Accept button */}
            {assignment.request_status === "assigned" && (
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="lg"
                  disabled={acting}
                  onClick={() => handleDecline(assignment.request_id)}
                >
                  Decline
                </Button>
                <Button
                  variant="teal"
                  size="lg"
                  fullWidth
                  disabled={acting}
                  onClick={() => handleAccept(assignment.request_id)}
                >
                  {acting ? "Accepting..." : "Accept Assignment"}
                </Button>
              </div>
            )}

            {/* Journey status controls */}
            {assignment.request_status === "enroute_scene" && (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={acting}
                onClick={() =>
                  handleStatusUpdate(assignment.request_id, "on_scene")
                }
              >
                {acting ? "Updating..." : "Mark Arrived at Pickup"}
              </Button>
            )}

            {assignment.request_status === "on_scene" && (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={acting}
                onClick={() =>
                  handleStatusUpdate(assignment.request_id, "transporting")
                }
              >
                {acting ? "Updating..." : "Confirm Patient Onboard"}
              </Button>
            )}

            {assignment.request_status === "transporting" && (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={acting}
                onClick={() =>
                  handleStatusUpdate(assignment.request_id, "at_hospital")
                }
              >
                {acting ? "Updating..." : "Confirm Arrival at Hospital"}
              </Button>
            )}
          </div>

          {/* Location panel */}
          <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-3">
            <h3 className="text-sm font-bold text-navy">GPS Position</h3>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="teal"
                size="sm"
                disabled={realGpsActive || !ambulanceId}
                onClick={startRealGps}
              >
                Start GPS Tracking
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!realGpsActive}
                onClick={stopRealGps}
              >
                Stop GPS Tracking
              </Button>
            </div>
            {realGpsError && (
              <AlertBanner tone="warning" title="GPS error" description={realGpsError} />
            )}
            {realGpsStatus && (
              <div className="text-[11px] text-teal-700 bg-teal-50 border border-teal-200 rounded px-2 py-1">
                {realGpsStatus}
              </div>
            )}
            <div className="text-xs text-ink-secondary space-y-1">
              <p>
                <span className="font-semibold text-navy">Longitude:</span>{" "}
                {location?.lng?.toFixed(6) ?? "N/A"}
              </p>
              <p>
                <span className="font-semibold text-navy">Latitude:</span>{" "}
                {location?.lat?.toFixed(6) ?? "N/A"}
              </p>
              <p>
                <span className="font-semibold text-navy">Updated:</span>{" "}
                {location?.updatedAt ?? "N/A"}
              </p>
              <p>
                <span className="font-semibold text-navy">Simulating:</span>{" "}
                {location?.isSimulating ? "Yes (SIMULATED GPS)" : "No"}
              </p>
            </div>
            {location?.isSimulating && (
              <>
                <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                  SIMULATED GPS — backend-controlled movement, not real vehicle
                  tracking
                </div>
                <div className="text-[11px] text-ink-muted">
                  ESTIMATED ETA — based on simulated speed, not real traffic
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}