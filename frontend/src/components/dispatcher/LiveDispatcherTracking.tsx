"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { getAccessToken } from "@/lib/auth"
import { createTopicSocket, type WsConnectionState, type WsAmbulanceUpdate } from "@/lib/ws-client"
import {
  fetchActiveDispatches,
  fetchTrackingLocation,
  type TrackingDispatch,
  type TrackingLocation,
  type WsLocationUpdate,
} from "@/lib/tracking-api"
import { Button } from "@/components/ui/Button"
import { StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { EmptyState } from "@/components/ui/EmptyState"

const JOURNEY_STATUS_LABELS: Record<string, string> = {
  assigned: "Ambulance assigned",
  enroute_scene: "Ambulance on the way",
  on_scene: "On scene",
  transporting: "Transporting to hospital",
  at_hospital: "Arrived at hospital",
  closed: "Closed",
  cancelled: "Cancelled",
  pending: "Waiting for assignment",
}

export function LiveDispatcherTracking() {
  const [dispatches, setDispatches] = useState<TrackingDispatch[]>([])
  const [locations, setLocations] = useState<Record<string, TrackingLocation>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [wsState, setWsState] = useState<WsConnectionState>("connecting")
  const socketRef = useRef<{ close: () => void; pause: () => void; resume: () => void } | null>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const loadDispatches = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchActiveDispatches()
      setDispatches(data)
      const locs: Record<string, TrackingLocation> = {}
      for (const d of data) {
        if (d.ambulance_id) {
          try {
            const loc = await fetchTrackingLocation(d.ambulance_id)
            locs[d.ambulance_id] = loc
          } catch {
            // Ignore individual location errors
          }
        }
      }
      setLocations(locs)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dispatches")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDispatches()
  }, [loadDispatches])

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return

    const socket = createTopicSocket<WsLocationUpdate | WsAmbulanceUpdate>({
      topic: "ambulances",
      token,
      onMessage: (payload) => {
        if ("location_lng" in payload && "location_lat" in payload && "ambulance_id" in payload) {
          const update = payload as WsLocationUpdate
          setLocations((prev) => ({
            ...prev,
            [update.ambulance_id]: {
              ambulance_id: update.ambulance_id,
              location_lng: update.location_lng,
              location_lat: update.location_lat,
              location_updated_at: update.timestamp,
              simulated: update.simulated ?? true,
              is_simulating: update.simulated ?? true,
            },
          }))
          setDispatches((prev) =>
            prev.map((d) =>
              d.request_id === update.request_id
                ? { ...d, request_status: update.journey_status }
                : d
            )
          )
        }
      },
      onStateChange: setWsState,
    })

    socketRef.current = socket
    return () => {
      socket.close()
      socketRef.current = null
    }
  }, [])

  useEffect(() => {
    const poll = async () => {
      try {
        const data = await fetchActiveDispatches()
        setDispatches(data)
        const locs: Record<string, TrackingLocation> = {}
        for (const d of data) {
          if (d.ambulance_id) {
            try {
              const loc = await fetchTrackingLocation(d.ambulance_id)
              locs[d.ambulance_id] = loc
            } catch {
              // Ignore
            }
          }
        }
        setLocations(locs)
      } catch {
        // Ignore polling errors
      }
    }

    pollIntervalRef.current = setInterval(poll, 5000)
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
        pollIntervalRef.current = null
      }
    }
  }, [])

  if (loading) {
    return <p className="text-xs text-ink-muted">Loading dispatch tracking...</p>
  }

  if (error) {
    return <AlertBanner tone="warning" title="Error" description={error} />
  }

  if (dispatches.length === 0) {
    return (
      <EmptyState
        title="No active dispatches"
        description="No ambulances are currently assigned. Assign an ambulance from the dispatch console."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-navy">Live Dispatcher Tracking (M4)</h2>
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
          <Button variant="secondary" size="sm" onClick={loadDispatches}>
            Refresh
          </Button>
        </div>
      </div>

      {wsState !== "connected" && (
        <AlertBanner
          tone="warning"
          title="Connection lost"
          description="Live updates paused. Using polling fallback. Reconnecting..."
        />
      )}

      <div className="space-y-3">
        {dispatches.map((d) => {
          const loc = locations[d.ambulance_id]
          return (
            <div
              key={d.id}
              className="bg-white rounded-card border border-border p-4 shadow-card space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-bold text-ink-muted">
                    REQUEST {d.request_id?.slice(0, 8)}…
                  </p>
                  <p className="text-sm font-bold text-navy">
                    {d.ambulance_call_sign ?? "Unknown"} · {d.priority}
                  </p>
                </div>
                <StatusBadge
                  tone={
                    d.request_status === "assigned"
                      ? "available"
                      : d.request_status === "enroute_scene"
                        ? "enroute"
                        : "completed"
                  }
                  label={JOURNEY_STATUS_LABELS[d.request_status] ?? d.request_status}
                />
              </div>

              <div className="text-xs text-ink-secondary space-y-1">
                <p>
                  <span className="font-semibold text-navy">Ambulance ID:</span> {d.ambulance_id}
                </p>
                {loc && loc.location_lng !== null && loc.location_lat !== null && (
                  <>
                    <p>
                      <span className="font-semibold text-navy">Location:</span>{" "}
                      {loc.location_lng.toFixed(6)}, {loc.location_lat.toFixed(6)}
                    </p>
                    <p>
                      <span className="font-semibold text-navy">Last updated:</span>{" "}
                      {loc.location_updated_at ?? "N/A"}
                    </p>
                    <p>
                      <span className="font-semibold text-navy">GPS source:</span>{" "}
                      {loc.simulated === false ? "REAL GPS" : "SIMULATED GPS"}
                    </p>
                  </>
                )}
                {d.address_text && (
                  <p>
                    <span className="font-semibold text-navy">Pickup:</span> {d.address_text}
                  </p>
                )}
              </div>

              {loc && (
                <div
                  className={`text-[11px] rounded px-2 py-1 border ${
                    loc.simulated === false
                      ? "text-teal-700 bg-teal-50 border-teal-200"
                      : "text-amber-700 bg-amber-50 border-amber-200"
                  }`}
                >
                  {loc.simulated === false
                    ? "REAL GPS — device-reported location"
                    : "SIMULATED GPS — backend-controlled movement, not real vehicle tracking"}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}