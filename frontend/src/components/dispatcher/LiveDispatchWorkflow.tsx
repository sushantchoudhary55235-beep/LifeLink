"use client"

import { useCallback, useEffect, useState } from "react"
import { apiFetch } from "@/lib/api"
import {
  fetchEmergencyRequests,
  fetchRecommendations,
  assignAmbulance,
  type BackendRecommendation,
  type BackendRecommendationsResponse,
  type BackendRequest,
} from "@/lib/dispatcher-api"

interface HospitalOption {
  id: string
  name: string
  diversion_status: string
  ed_beds: number
  icu_beds: number
}
import { Button } from "@/components/ui/Button"
import { StatusBadge } from "@/components/ui/Badge"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { EmptyState } from "@/components/ui/EmptyState"

export function LiveDispatchWorkflow() {
  const [requests, setRequests] = useState<BackendRequest[]>([])
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null)
  const [recommendations, setRecommendations] =
    useState<BackendRecommendationsResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [conflict, setConflict] = useState<string | null>(null)
  const [hospitals, setHospitals] = useState<HospitalOption[]>([])
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>("")

  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchEmergencyRequests()
      setRequests(data)
      if (data.length > 0 && !selectedRequestId) {
        setSelectedRequestId(data[0].id)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load requests")
    } finally {
      setLoading(false)
    }
  }, [selectedRequestId])

  useEffect(() => {
    loadRequests()
  }, [loadRequests])

  useEffect(() => {
    async function loadHospitals() {
      try {
        const json = await apiFetch<HospitalOption[]>("/api/v1/hospitals")
        setHospitals(json)
        if (json.length > 0 && !selectedHospitalId) {
          setSelectedHospitalId(json[0].id)
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load hospitals")
      }
    }
    loadHospitals()
  }, [])

  const loadRecommendations = useCallback(async (requestId: string) => {
    setLoading(true)
    setError(null)
    setRecommendations(null)
    try {
      const data = await fetchRecommendations(requestId)
      setRecommendations(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load recommendations")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedRequestId) {
      loadRecommendations(selectedRequestId)
    }
  }, [selectedRequestId, loadRecommendations])

  const handleAssign = useCallback(
    async (ambulanceId: string) => {
      if (!selectedRequestId) return
      setAssigning(true)
      setError(null)
      setConflict(null)
      setSuccess(null)
      try {
        const result = await assignAmbulance(selectedRequestId, ambulanceId, selectedHospitalId || undefined)
        setSuccess(
          `${result.ambulance_call_sign} assigned to request ${result.request_id}${result.hospital_id ? ` (hospital: ${result.hospital_id})` : ""}`
        )
        // Refresh data
        await loadRequests()
        await loadRecommendations(selectedRequestId)
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Assignment failed"
        if (msg.toLowerCase().includes("conflict") || msg.includes("409")) {
          setConflict(msg)
        } else {
          setError(msg)
        }
      } finally {
        setAssigning(false)
      }
    },
    [selectedRequestId, loadRequests, loadRecommendations]
  )

  const selectedRequest = requests.find((r) => r.id === selectedRequestId)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-navy">Live Dispatch Workflow</h2>
        <button
          type="button"
          onClick={loadRequests}
          className="text-xs font-semibold text-info-700 hover:underline"
        >
          Refresh
        </button>
      </div>

      {error && <AlertBanner tone="warning" title="Error" description={error} />}
      {conflict && (
        <AlertBanner tone="warning" title="Conflict" description={conflict} />
      )}
      {success && (
        <AlertBanner tone="info" title="Success" description={success} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Request selector */}
        <div className="bg-white rounded-card border border-border p-4 shadow-card">
          <h3 className="text-sm font-bold text-navy mb-3">Emergency Requests</h3>
          {loading && requests.length === 0 ? (
            <p className="text-xs text-ink-muted">Loading...</p>
          ) : requests.length === 0 ? (
            <EmptyState
              title="No requests"
              description="No emergency requests found in the backend."
            />
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {requests.map((req) => (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedRequestId(req.id)}
                  className={`w-full text-left p-3 rounded-control border transition-colors ${
                    selectedRequestId === req.id
                      ? "border-teal bg-teal-50/40"
                      : "border-border hover:bg-surface-app"
                  }`}
                >
                  <p className="font-mono text-xs font-bold text-navy">{req.id}</p>
                  <p className="text-sm font-semibold text-navy mt-1">
                    {req.chief_complaint ?? "Emergency"}
                  </p>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {req.address_text ?? "No address"} · {req.priority}
                  </p>
                  <div className="mt-2">
                    <StatusBadge
                      tone={
                        req.status === "pending"
                          ? "available"
                          : req.status === "assigned"
                            ? "enroute"
                            : "cancelled"
                      }
                      label={req.status}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recommendations */}
        <div className="lg:col-span-2 bg-white rounded-card border border-border p-4 shadow-card">
          <div className="mb-3">
            <label className="block text-xs font-semibold text-navy mb-1.5">
              Receiving hospital
            </label>
            <select
              value={selectedHospitalId}
              onChange={(e) => setSelectedHospitalId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-control border border-border-strong bg-white text-xs text-navy"
            >
              <option value="">No hospital selected</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.diversion_status} · ED {h.ed_beds})
                </option>
              ))}
            </select>
          </div>

          <h3 className="text-sm font-bold text-navy mb-3">
            Recommendations for {selectedRequestId ?? "—"}
          </h3>

          {loading && !recommendations ? (
            <p className="text-xs text-ink-muted">Loading recommendations...</p>
          ) : !recommendations ? (
            <EmptyState
              title="Select a request"
              description="Choose an emergency request to see ambulance recommendations."
            />
          ) : recommendations.no_availability ? (
            <AlertBanner
              tone="warning"
              title="No eligible ambulances"
              description={recommendations.message}
            />
          ) : (
            <div className="space-y-3">
              {recommendations.candidates.map((cand: BackendRecommendation, idx: number) => (
                <div
                  key={cand.ambulance_id}
                  className={`rounded-card border p-4 ${
                    cand.eligible
                      ? idx === 0
                        ? "border-teal bg-teal-50/40"
                        : "border-border bg-surface-app/60"
                      : "border-border bg-gray-50 opacity-70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-navy">
                          {cand.call_sign}
                        </span>
                        {cand.eligible && idx === 0 && (
                          <span className="text-[10px] font-bold uppercase tracking-wide bg-teal text-white px-1.5 py-0.5 rounded">
                            Recommended
                          </span>
                        )}
                        {!cand.eligible && (
                          <span className="text-[10px] font-bold uppercase tracking-wide bg-gray-400 text-white px-1.5 py-0.5 rounded">
                            Ineligible
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-secondary mt-0.5">
                        {cand.distance_km != null
                          ? `${cand.distance_km.toFixed(1)} km`
                          : "N/A"}{" "}
                        ·{" "}
                        {cand.eta_min != null
                          ? `${cand.eta_min.toFixed(0)} min ETA`
                          : "N/A ETA"}
                      </p>
                      <p className="text-xs text-ink-muted mt-1">
                        {cand.explanation}
                      </p>
                      <div className="flex gap-2 mt-2 text-[11px]">
                        <span
                          className={
                            cand.suitability.availability
                              ? "text-teal-700"
                              : "text-red-600"
                          }
                        >
                          Availability:{" "}
                          {cand.suitability.availability ? "✓" : "✗"}
                        </span>
                        <span
                          className={
                            cand.suitability.crew
                              ? "text-teal-700"
                              : "text-red-600"
                          }
                        >
                          Crew: {cand.suitability.crew ? "✓" : "✗"}
                        </span>
                        <span
                          className={
                            cand.suitability.equipment
                              ? "text-teal-700"
                              : "text-red-600"
                          }
                        >
                          Equipment: {cand.suitability.equipment ? "✓" : "✗"}
                        </span>
                      </div>
                    </div>
                    {cand.eligible && selectedRequest?.status === "pending" && (
                      <Button
                        variant={idx === 0 ? "primary" : "secondary"}
                        size="sm"
                        disabled={assigning}
                        onClick={() => handleAssign(cand.ambulance_id)}
                      >
                        {assigning ? "Assigning..." : "Assign"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
