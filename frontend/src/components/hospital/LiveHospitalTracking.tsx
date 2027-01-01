"use client"

import { useState, useEffect, useCallback } from "react"
import {
  fetchIncomingEmergencies,
  acknowledgeIncomingEmergency,
  updateHospitalReadiness,
  completeHospitalHandover,
  type IncomingEmergency,
} from "@/lib/hospital-api"
import { useToast } from "@/components/ui/Toast"
import { EmptyState } from "@/components/ui/EmptyState"
import { Button } from "@/components/ui/Button"
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { createTopicSocket, getTokenFromStorage } from "@/lib/ws-client"
import { getAccessToken } from "@/lib/auth"

export function LiveHospitalTracking({ hospitalId }: { hospitalId: string }) {
  const { showToast } = useToast()
  const [incoming, setIncoming] = useState<IncomingEmergency[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [wsState, setWsState] = useState<string>("connecting")

  const loadIncoming = useCallback(async () => {
    try {
      setLoading(true)
      const data = await fetchIncomingEmergencies(hospitalId)
      setIncoming(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incoming emergencies")
    } finally {
      setLoading(false)
    }
  }, [hospitalId])

  useEffect(() => {
    loadIncoming()
  }, [loadIncoming])

  // WebSocket for real-time updates
  useEffect(() => {
    const token = getAccessToken() ?? getTokenFromStorage()
    if (!token) return

    const socket = createTopicSocket({
      topic: "requests",
      token,
      onMessage: (data: unknown) => {
        const msg = data as Record<string, unknown>
        if (
          msg.type === "hospital_alert" ||
          msg.type === "hospital_acknowledged" ||
          msg.type === "hospital_readiness_updated" ||
          msg.type === "hospital_arrival" ||
          msg.type === "handover_completed"
        ) {
          loadIncoming()
        }
      },
      onStateChange: (state) => setWsState(state),
    })

    return () => socket.close()
  }, [hospitalId, loadIncoming])

  const handleAcknowledge = async (dispatchId: string) => {
    try {
      await acknowledgeIncomingEmergency(hospitalId, dispatchId)
      showToast("Patient acknowledged", "success", "Care team preparing for arrival.")
      loadIncoming()
    } catch (err) {
      showToast("Error", "error", err instanceof Error ? err.message : "Failed to acknowledge")
    }
  }

  const handleReadiness = async (dispatchId: string, status: string) => {
    try {
      await updateHospitalReadiness(hospitalId, dispatchId, status)
      showToast("Readiness updated", "success", `Status set to ${status}.`)
      loadIncoming()
    } catch (err) {
      showToast("Error", "error", err instanceof Error ? err.message : "Failed to update readiness")
    }
  }

  const handleHandover = async (dispatchId: string) => {
    try {
      await completeHospitalHandover(hospitalId, dispatchId)
      showToast("Handover completed", "success", "Emergency closed.")
      loadIncoming()
    } catch (err) {
      showToast("Error", "error", err instanceof Error ? err.message : "Failed to complete handover")
    }
  }

  if (loading) {
    return <div className="p-4 text-center text-ink-secondary">Loading incoming emergencies...</div>
  }

  if (error) {
    return (
      <AlertBanner tone="error" title="Error" description={error} />
    )
  }

  if (incoming.length === 0) {
    return (
      <EmptyState
        title="No incoming patients right now"
        description="Assigned transports heading to this facility will appear automatically."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="text-xs text-ink-muted">
        Connection: {wsState} · SIMULATED GPS data
      </div>
      {incoming.map((inc) => (
        <div
          key={inc.incoming_id}
          className="bg-white rounded-card border border-border p-5 shadow-card space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-navy">{inc.request_id}</span>
                <PriorityBadge priority={inc.priority} />
                <StatusBadge tone="available" label={inc.readiness_status} />
                {inc.ambulance_call_sign && (
                  <span className="text-xs text-ink-secondary">
                    Unit {inc.ambulance_call_sign}
                  </span>
                )}
              </div>
              <h3 className="text-xl font-bold text-navy mt-1.5">
                {inc.readiness_status === "ready" ? "Ready for arrival" : "Prepare for arrival"}
              </h3>
              <p className="text-sm text-ink-secondary mt-0.5">
                {inc.chief_complaint && `Reported: ${inc.chief_complaint} · `}
                {inc.ambulance_status && `Ambulance status: ${inc.ambulance_status}`}
              </p>
              {inc.eta && (
                <p className="text-xs text-ink-muted mt-1">
                  ETA: {new Date(inc.eta).toLocaleTimeString()} (SIMULATED)
                </p>
              )}
            </div>
          </div>

          {inc.ambulance_location_lng != null && inc.ambulance_location_lat != null && (
            <div className="text-xs text-ink-secondary mt-1">
              <span className="font-semibold text-navy">Simulated GPS:</span>{" "}
              {inc.ambulance_location_lng.toFixed(6)}, {inc.ambulance_location_lat.toFixed(6)}
              <span className="text-[11px] text-amber-700 ml-2">(SIMULATED)</span>
            </div>
          )}
          <div className="flex flex-wrap gap-2.5 pt-3 border-t border-border">
            {inc.readiness_status === "notified" && (
              <Button
                variant="primary"
                onClick={() => handleAcknowledge(inc.dispatch_id)}
              >
                Acknowledge patient
              </Button>
            )}
            {inc.readiness_status === "acknowledged" && (
              <>
                <Button
                  variant="secondary"
                  onClick={() => handleReadiness(inc.dispatch_id, "ready")}
                >
                  Confirm ready
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleReadiness(inc.dispatch_id, "standby")}
                >
                  Standby
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleReadiness(inc.dispatch_id, "divert")}
                >
                  Cannot receive
                </Button>
              </>
            )}
            {inc.ambulance_status === "at_hospital" && (
              <Button
                variant="teal"
                onClick={() => handleHandover(inc.dispatch_id)}
              >
                Complete handover
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}