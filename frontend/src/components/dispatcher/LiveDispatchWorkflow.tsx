"use client"

import { useEffect, useRef, useState } from "react"
import { CheckCircle2, MapPin } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { apiFetch, ROUTES } from "@/lib/api"
import type { RequestResponse } from "@/lib/types"
import {
  assignAmbulance, fetchDispatchForRequest, fetchRecommendations,
  type BackendRequest, type BackendRecommendation, type BackendRecommendationsResponse,
} from "@/lib/dispatcher-api"
import type { Hospital } from "./DispatcherConsole"

interface Props {
  request: BackendRequest
  hospitals: Hospital[]
  blocked: boolean
  onBusy: (busy: boolean) => void
  refresh: () => void
  onFailure: (message: string) => void
  onConfirmed: (message: string) => void
}

function travel(unit: BackendRecommendation) {
  const distance = unit.distance_km == null ? "Distance unavailable" : unit.distance_km.toFixed(1) + " km"
  const eta = unit.eta_min == null ? "ETA unavailable" : unit.eta_min.toFixed(0) + " min ETA"
  return distance + " · " + eta
}

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (/token|unauthenticated|not authenticated|401/i.test(message)) return "Session unavailable. Sign in again."
  if (/already|conflict|409|expected available|expected pending/i.test(message)) return "Request or unit changed. Review the refreshed queue. " + message
  if (!message || message.includes("[object Object]")) return "Check the request details and connection, then refresh."
  return message
}

export function LiveDispatchWorkflow({ request, hospitals, blocked, onBusy, refresh, onConfirmed, onFailure }: Props) {
  const [recommendations, setRecommendations] = useState<BackendRecommendationsResponse>()
  const [patient, setPatient] = useState<RequestResponse>()
  const [hospitalId, setHospitalId] = useState("")
  const [review, setReview] = useState<BackendRecommendation>()
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState("")
  const [detailsError, setDetailsError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const lock = useRef(false)
  const id = request.id
  const hospital = hospitals.find(h => h.id === hospitalId)
  const invalidHospital = !!hospitalId && (!hospital || hospital.diversion_status?.toLowerCase() === "full")
  const reload = () => { setRetry(n => n + 1); refresh() }

  useEffect(() => {
    let current = true
    setError("")
    setPatient(undefined)
    setDetailsError("")
    setRecommendations(undefined)
    setReview(undefined)
    apiFetch<RequestResponse>(ROUTES.EMERGENCY_REQUESTS + "/" + id)
      .then(data => {
        if (data.id !== id) throw new Error("Unexpected request details.")
        if (current) setPatient(data)
      })
      .catch(e => { if (current) setDetailsError(failure(e)) })
    fetchRecommendations(id).then(data => {
      if (data.request_id !== id) throw new Error("Recommendation request mismatch. Refresh before assigning.")
      if (current) setRecommendations(data)
    }).catch(e => { if (current) setError("Recommendations unavailable. " + failure(e)) })
    return () => { current = false }
  }, [id, request.updated_at, retry])

  const disabled = blocked || invalidHospital || patient?.status !== "pending" || submitting
  const pickup = request.address_text || "Address unavailable"
  const point = request.location_lat != null && request.location_lng != null
    ? request.location_lat.toFixed(6) + ", " + request.location_lng.toFixed(6) : ""
  const destination = hospital?.name || "No hospital selected"

  async function confirm() {
    if (lock.current || !review?.eligible || disabled || recommendations?.request_id !== id) return
    lock.current = true
    const unit = review.ambulance_id
    const target = hospitalId || undefined
    setSubmitting(true)
    onBusy(true)
    setError("")
    let posted = false
    try {
      const [latest, liveRequest] = await Promise.all([
        fetchRecommendations(id),
        apiFetch<RequestResponse>(ROUTES.EMERGENCY_REQUESTS + "/" + id),
      ])
      if (liveRequest.id !== id || liveRequest.status !== "pending" ||
          liveRequest.updated_at !== patient?.updated_at ||
          liveRequest.location_lat !== request.location_lat || liveRequest.location_lng !== request.location_lng) {
        throw new Error("Request changed. Refresh and review the latest details.")
      }
      if (latest.request_id !== id || latest.no_availability ||
        !latest.candidates.some(c => c.ambulance_id === unit && c.eligible)) {
        throw new Error("The selected ambulance is no longer eligible.")
      }
      posted = true
      const result = await assignAmbulance(id, unit, target)
      if (!result.id || result.request_id !== id || result.ambulance_id !== unit ||
          (target && result.hospital_id !== target) || result.status.toLowerCase() !== "assigned") {
        throw new Error("Unexpected assignment response. Check active dispatches.")
      }
      onConfirmed(result.ambulance_call_sign + " assigned to " + id + " · " + destination)
    } catch (e) {
      let reason = failure(e)
      if (posted) {
        try {
          const existing = await fetchDispatchForRequest(id)
          if (existing.request_id === id && existing.id && existing.status.toLowerCase() === "assigned") {
            if (existing.ambulance_id === unit && (!target || existing.hospital_id === target)) {
              onConfirmed("Verified existing assignment · " + existing.ambulance_call_sign + " · " + id)
              return
            }
            reason = "Another assignment exists. Check active dispatches before proceeding."
          }
        } catch {
          reason += " Assignment unconfirmed. Check active dispatches before retrying."
        }
      }
      onFailure(id + " · " + reason)
      setRetry(n => n + 1)
    } finally {
      setReview(undefined)
      setSubmitting(false)
      onBusy(false)
      lock.current = false
      refresh()
    }
  }

  return (
    <div className="min-w-0 space-y-4 break-words">
      <section className="rounded-card bg-white border border-border shadow-card p-4 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h2 className="text-lg font-bold">{request.chief_complaint || "Emergency details"}</h2>
          <Button size="sm" variant="secondary" disabled={submitting} onClick={() => { setError(""); reload() }}>Refresh review</Button>
        </div>
        <p className="text-xs text-ink-secondary break-all">{id} · {request.priority} · {request.status}</p>
        <div className="bg-surface-app rounded-control p-3 flex gap-2">
          <MapPin className="shrink-0 text-action" size={18} />
          <div className="min-w-0"><strong>{pickup}</strong><p className="text-xs mt-1">{point || "Pickup coordinates unavailable"}</p></div>
        </div>
        {detailsError && <AlertBanner tone="warning" title="Patient details unavailable" description={detailsError} />}
        {patient && <>
          {patient.is_dead_unresponsive && <AlertBanner tone="error" title="Unresponsive indicator reported" />}
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            {[["Age", patient.patient_age], ["Sex", patient.patient_sex], ["Triage score", patient.triage_score],
              ["Symptoms", patient.symptoms?.join(", ") || undefined]].map(([key,value]) =>
              <div key={key}><dt className="text-xs text-ink-secondary">{key}</dt><dd>{value ?? "Not provided"}</dd></div>)}
          </dl>
          {patient.status !== "pending" && <AlertBanner tone="warning" title="Request no longer pending" />}
        </>}
        <label className="block text-sm font-semibold">Receiving hospital (optional)
          <select disabled={submitting} value={hospitalId} onChange={e => setHospitalId(e.target.value)}
            className="mt-2 block w-full min-h-[44px] border border-border-strong rounded-control px-2 bg-white font-normal">
            <option value="">No hospital selected</option>
            {hospitals.map(h => <option key={h.id} value={h.id} disabled={h.diversion_status?.toLowerCase() === "full"}>
              {h.name} · Diversion {h.diversion_status || "unknown"} · ED beds {h.ed_beds ?? "—"}
            </option>)}
          </select>
        </label>
        {invalidHospital && <AlertBanner tone="warning" title="Select another receiving hospital" />}
      </section>
      {error && <AlertBanner tone="error" title="Review required" description={error} />}
      <section className="space-y-3">
        <h2 className="font-bold">Smart Response recommendations</h2>
        {!recommendations && !error && <p role="status">Checking eligible ambulances…</p>}
        {recommendations?.no_availability && <AlertBanner tone="warning" title="No eligible ambulances" description={recommendations.message} />}
        {recommendations?.candidates.map(unit => {
          const best = unit.eligible && recommendations.recommended_ambulance_id === unit.ambulance_id
          return <article key={unit.ambulance_id} className={"space-y-3 border rounded-card p-4 bg-white " + (best ? "border-teal" : "border-border")}>
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{unit.call_sign}</strong>
              <span className={unit.eligible ? "font-semibold text-teal-700 text-sm" : "font-semibold text-action text-sm"}>
                {best ? "Recommended" : unit.eligible ? "Eligible" : "Ineligible"}
              </span>
            </div>
            <p className="text-sm font-semibold">{travel(unit)}</p>
            <p className="text-sm text-ink-secondary">{unit.explanation}</p>
            <div className="flex flex-wrap gap-3 text-xs">
              {Object.entries(unit.suitability).map(([name, ok]) => <span key={name} className={"capitalize " + (ok ? "text-teal-700" : "text-action")}>
                {ok && <CheckCircle2 size={14} className="inline mr-1" />}{name} · {ok == null ? "Unknown" : ok ? "Yes" : "No"}
              </span>)}
            </div>
            {unit.eligible && !recommendations.no_availability &&
              <Button disabled={disabled} onClick={() => setReview(unit)}>Review {unit.call_sign}</Button>}
          </article>
        })}
      </section>
      <Modal open={!!review} onClose={() => { if (!lock.current) setReview(undefined) }} title="Confirm assignment" eyebrow="Dispatch review">
        {review && <div className="space-y-3 text-sm break-words">
          <p className="break-all">{id}</p>
          <p><b>{request.priority} · {request.chief_complaint || "Emergency"}</b></p>
          <p>Pickup · {pickup} {point}</p>
          <p>Receiving hospital · {destination}</p>
          <p><b>{review.call_sign} · Eligible</b> · {travel(review)}</p>
          {invalidHospital && <p role="alert">Hospital no longer available. Go back to update it.</p>}
          <Button fullWidth disabled={disabled} loading={submitting} onClick={confirm}>Confirm assignment</Button>
          <Button fullWidth variant="secondary" disabled={submitting} onClick={() => setReview(undefined)}>Go back</Button>
        </div>}
      </Modal>
    </div>
  )
}
