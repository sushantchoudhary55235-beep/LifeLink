"use client"

import { useState } from "react"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  MapPin,
  Phone,
  Plus,
  Search,
  Users,
} from "lucide-react"
import {
  EMERGENCY_CATEGORIES,
  PRESET_ADDRESSES,
  type DemoEmergencyRequest,
  type DemoPriority,
  type PresetAddress,
} from "@/lib/mock-data"
import { useDemo } from "@/lib/demo-store"
import { apiFetch, ROUTES } from "@/lib/api"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { useToast } from "@/components/ui/Toast"

interface BookingFlowProps {
  onSubmitted: (req: DemoEmergencyRequest) => void
  onCancel?: () => void
}

export function BookingFlow({ onSubmitted, onCancel }: BookingFlowProps) {
  const { showToast } = useToast()

  const [step, setStep] = useState<1 | 2 | 3>(1)

  // Step 1: Pickup
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedPreset, setSelectedPreset] = useState<PresetAddress>(PRESET_ADDRESSES[0])
  const [customAddress, setCustomAddress] = useState(PRESET_ADDRESSES[0].label)
  const [landmark, setLandmark] = useState(PRESET_ADDRESSES[0].landmark)
  const [locationModalOpen, setLocationModalOpen] = useState(false)

  // Step 2: Details
  const [category, setCategory] = useState<string>("Chest pain")
  const [priority, setPriority] = useState<DemoPriority>("critical")
  const [contactPhone, setContactPhone] = useState("(202) 555-0148")
  const [patientCount, setPatientCount] = useState(1)
  const [isUnresponsive, setIsUnresponsive] = useState(false)
  const [patientName, setPatientName] = useState("")
  const [patientAge, setPatientAge] = useState("")
  const [additionalNotes, setAdditionalNotes] = useState("")
  const [optionalModalOpen, setOptionalModalOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const filteredPresets = PRESET_ADDRESSES.filter(
    (p) =>
      p.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.district.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleSelectPreset = (p: PresetAddress) => {
    setSelectedPreset(p)
    setCustomAddress(p.label)
    setLandmark(p.landmark)
    setFormError(null)
  }

  const handleSelectCategory = (cat: string) => {
    setCategory(cat)
    if (cat === "Chest pain" || cat === "Unconscious patient" || cat === "Breathing difficulty") {
      setPriority("critical")
    } else if (cat === "Accident or injury" || cat === "Pregnancy-related emergency") {
      setPriority("high")
    } else {
      setPriority("standard")
    }
    setFormError(null)
  }

  const goToStep2 = () => {
    if (!customAddress.trim()) {
      setFormError("Enter or select a pickup address before continuing.")
      return
    }
    setFormError(null)
    setStep(2)
  }

  const goToStep3 = () => {
    if (!category) {
      setFormError("Choose the option that best describes the situation.")
      return
    }
    if (!contactPhone.trim()) {
      setFormError("Provide a callback contact number so the crew or dispatcher can reach you.")
      return
    }
    setFormError(null)
    setStep(3)
  }

  const handleConfirm = async () => {
    setSubmitting(true)
    setFormError(null)
    try {
      const apiPriority =
        isUnresponsive || priority === "critical"
          ? "critical"
          : priority === "high"
            ? "urgent"
            : priority === "standard"
              ? "standard"
              : "low"
      const response = await apiFetch<{ id: string; status: string; created_at: string }>(
        ROUTES.EMERGENCY_REQUESTS,
        {
          method: "POST",
          body: JSON.stringify({
            priority: apiPriority,
            location_lng: selectedPreset.lng,
            location_lat: selectedPreset.lat,
            address_text: customAddress.trim(),
            chief_complaint: category,
            patient_age: patientAge ? Number(patientAge) : undefined,
            is_dead_unresponsive: isUnresponsive,
            idempotency_key: crypto.randomUUID(),
          }),
        }
      )
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      const req: DemoEmergencyRequest = {
        id: response.id,
        patientName: patientName || "You",
        contactPhone: contactPhone.trim(),
        category,
        priority: isUnresponsive ? "critical" : priority,
        patientCount,
        patientAge: patientAge || undefined,
        additionalNotes: additionalNotes || undefined,
        address: customAddress.trim(),
        district: selectedPreset.district,
        landmark: landmark.trim() || undefined,
        point: selectedPreset.point,
        stage: "received",
        submittedAt: now,
        updatedAt: now,
        timeline: [
          {
            id: `${response.id}-1`,
            label: "Request received",
            time: now,
            detail: `Pickup and callback contact captured for ${customAddress.trim()}.`,
            actor: "patient",
          },
        ],
      }
      showToast("Request received", "success", `${response.id} is awaiting dispatcher review.`)
      onSubmitted(req)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to submit request.")
      showToast("Submission failed", "error", "Could not reach the backend.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Step Header & Progress */}
      <div className="bg-white rounded-card border border-border p-4 shadow-card">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Step {step} of 3 / {step === 1 ? "Pickup" : step === 2 ? "Details" : "Review"}
            </p>
            <h2 className="text-xl font-bold text-navy mt-0.5">
              {step === 1
                ? "Where should we go?"
                : step === 2
                  ? "What happened?"
                  : "Review your request"}
            </h2>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="text-xs font-semibold text-ink-secondary hover:text-navy px-2 py-1.5 rounded-control hover:bg-surface-app"
            >
              Cancel
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2" aria-label="Booking steps progress">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-colors ${
                n <= step ? "bg-action" : "bg-border"
              }`}
            />
          ))}
        </div>
      </div>

      {formError && (
        <AlertBanner tone="error" title="Please check your entry" description={formError} />
      )}

      {/* STEP 1: Pickup Location */}
      {step === 1 && (
        <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-5">
          <p className="text-sm text-ink-secondary">
            Confirm the exact spot where the ambulance crew should meet you.
          </p>

          <Button
            variant="secondary"
            fullWidth
            onClick={() => setLocationModalOpen(true)}
            className="justify-start border-dashed"
          >
            <Crosshair className="h-4 w-4 text-teal shrink-0" aria-hidden="true" />
            <span>Use current location (Demo pin)</span>
          </Button>

          <div>
            <label htmlFor="pickup-search" className="block text-sm font-semibold text-navy mb-1.5">
              Search or enter an address
            </label>
            <div className="relative">
              <Search
                className="h-4 w-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="pickup-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search a place in Juniper District"
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredPresets.map((p) => {
              const active = selectedPreset.id === p.id && customAddress === p.label
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p)}
                  className={`text-left p-3.5 rounded-card border transition-colors min-h-[64px] ${
                    active
                      ? "border-navy bg-navy-50/60 ring-1 ring-navy"
                      : "border-border bg-surface-app hover:bg-white hover:border-border-strong"
                  }`}
                >
                  <span className="flex items-start gap-2">
                    <MapPin
                      className={`h-4 w-4 mt-0.5 shrink-0 ${active ? "text-action" : "text-ink-muted"}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-navy truncate">{p.label}</span>
                      <span className="block text-xs text-ink-secondary truncate">{p.district}</span>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="rounded-card border border-teal-200 bg-teal-50/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                Confirmed pin (Fictional demo)
              </span>
              <CheckCircle2 className="h-4 w-4 text-teal" aria-hidden="true" />
            </div>
            <div>
              <label htmlFor="pickup-address" className="block text-xs font-semibold text-navy mb-1">
                Pickup address
              </label>
              <input
                id="pickup-address"
                type="text"
                value={customAddress}
                onChange={(e) => setCustomAddress(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-control border border-border-strong bg-white text-sm text-navy outline-none focus:border-info"
              />
            </div>
            <div>
              <label htmlFor="pickup-landmark" className="block text-xs font-semibold text-navy mb-1">
                Landmark (optional)
              </label>
              <input
                id="pickup-landmark"
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g., East entrance, next to blue doors"
                className="w-full min-h-[42px] px-3 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted outline-none focus:border-info"
              />
            </div>
          </div>

          <Button variant="primary" size="lg" fullWidth onClick={goToStep2}>
            Confirm pickup location
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* STEP 2: Emergency Details */}
      {step === 2 && (
        <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-5">
          <p className="text-sm text-ink-secondary">
            Choose what best describes the situation.{" "}
            <strong className="text-navy font-semibold">Categories are not diagnoses.</strong>
          </p>

          <fieldset>
            <legend className="text-sm font-semibold text-navy mb-2">Emergency category</legend>
            <div className="grid grid-cols-1 gap-2">
              {EMERGENCY_CATEGORIES.map((cat) => {
                const selected = category === cat
                return (
                  <label
                    key={cat}
                    className={`flex items-center justify-between gap-3 min-h-[48px] px-3.5 py-2.5 rounded-control border cursor-pointer transition-colors ${
                      selected
                        ? "border-navy bg-navy-50/70 ring-1 ring-navy font-semibold text-navy"
                        : "border-border bg-white text-navy hover:bg-surface-app"
                    }`}
                  >
                    <span className="flex items-center gap-3 text-sm">
                      <input
                        type="radio"
                        name="emergency-category"
                        value={cat}
                        checked={selected}
                        onChange={() => handleSelectCategory(cat)}
                        className="h-4 w-4 accent-navy"
                      />
                      {cat}
                    </span>
                    {selected && <CheckCircle2 className="h-4 w-4 text-teal shrink-0" aria-hidden="true" />}
                  </label>
                )
              })}
            </div>
          </fieldset>

          <label
            className={`flex items-start gap-3 p-3.5 rounded-card border cursor-pointer transition-colors ${
              isUnresponsive
                ? "border-action bg-emergency-50"
                : "border-border bg-surface-app hover:bg-white"
            }`}
          >
            <input
              type="checkbox"
              checked={isUnresponsive}
              onChange={(e) => setIsUnresponsive(e.target.checked)}
              className="h-4 w-4 mt-0.5 accent-action shrink-0"
            />
            <div className="text-sm">
              <span className="font-semibold text-navy flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-action shrink-0" aria-hidden="true" />
                Patient is unresponsive or not breathing
              </span>
              <span className="block text-xs text-ink-secondary mt-0.5">
                Flags this request as critical priority for immediate dispatcher review.
              </span>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label htmlFor="contact-phone" className="block text-sm font-semibold text-navy mb-1.5">
                Contact number
              </label>
              <div className="relative">
                <Phone className="h-4 w-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="contact-phone"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="(202) 555-0148"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-control border border-border-strong bg-white text-sm text-navy outline-none focus:border-info"
                />
              </div>
            </div>
            <div>
              <label htmlFor="patient-count" className="block text-sm font-semibold text-navy mb-1.5">
                Patients
              </label>
              <div className="relative">
                <Users className="h-4 w-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="patient-count"
                  type="number"
                  min={1}
                  max={10}
                  value={patientCount}
                  onChange={(e) => setPatientCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-control border border-border-strong bg-white text-sm text-navy tabular-nums outline-none focus:border-info"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOptionalModalOpen(true)}
            className="w-full min-h-[44px] px-4 rounded-control border border-dashed border-border-strong text-sm font-semibold text-navy hover:bg-surface-app inline-flex items-center justify-center gap-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {patientName || patientAge || additionalNotes
              ? "Edit optional information"
              : "Add optional information"}
          </button>

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
            <Button variant="secondary" size="lg" onClick={() => setStep(1)} className="sm:w-32">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Button>
            <Button variant="primary" size="lg" fullWidth onClick={goToStep3}>
              Review request
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Review & Confirm */}
      {step === 3 && (
        <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-5">
          <p className="text-sm text-ink-secondary">
            Check your pickup and contact details before sending your request to dispatch.
          </p>

          <div className="divide-y divide-border rounded-card border border-border bg-surface-app/60">
            <div className="p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Pickup location
                </p>
                <p className="text-sm font-bold text-navy mt-0.5">{customAddress}</p>
                {landmark && <p className="text-xs text-ink-secondary mt-0.5">{landmark}</p>}
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-info-700 hover:underline px-2 py-1"
              >
                Edit
              </button>
            </div>

            <div className="p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Reported emergency
                </p>
                <p className="text-sm font-bold text-navy mt-0.5">{category}</p>
                <p className="text-xs text-ink-secondary mt-0.5">
                  {patientCount} {patientCount === 1 ? "patient" : "patients"} · No diagnosis provided
                  {isUnresponsive ? " · Unresponsive flagged" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-xs font-semibold text-info-700 hover:underline px-2 py-1"
              >
                Edit
              </button>
            </div>

            <div className="p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Contact number
                </p>
                <p className="text-sm font-bold text-navy mt-0.5 tabular-nums">{contactPhone}</p>
                {(patientName || patientAge) && (
                  <p className="text-xs text-ink-secondary mt-0.5">
                    {[patientName, patientAge ? `Approx. age ${patientAge}` : ""].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="text-xs font-semibold text-info-700 hover:underline px-2 py-1"
              >
                Edit
              </button>
            </div>
          </div>

          <AlertBanner
            tone="info"
            title="What happens next?"
            description="Your request goes to a dispatcher. An ambulance is not dispatched until a unit is assigned and the crew accepts."
          />

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
            <Button variant="secondary" size="lg" onClick={() => setStep(2)} className="sm:w-32">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Button>
            <Button
              variant="emergency"
              size="lg"
              fullWidth
              loading={submitting}
              onClick={handleConfirm}
            >
              Confirm emergency request
            </Button>
          </div>
        </div>
      )}

      {/* Demo Current Location Modal */}
      <Modal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        eyebrow="Pickup location"
        title="Use your current location?"
        description="In this demo, choosing current location uses the fictional 24 Juniper Lane pin. You can enter a pickup address manually instead."
        size="sm"
      >
        <div className="space-y-2.5">
          <Button
            variant="primary"
            fullWidth
            onClick={() => {
              handleSelectPreset(PRESET_ADDRESSES[0])
              setLocationModalOpen(false)
              showToast("Location saved", "success", "24 Juniper Lane selected.")
            }}
          >
            Use demo location
          </Button>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setLocationModalOpen(false)}
          >
            Enter address manually
          </Button>
        </div>
      </Modal>

      {/* Optional Emergency Details Modal */}
      <Modal
        open={optionalModalOpen}
        onClose={() => setOptionalModalOpen(false)}
        eyebrow="Optional details"
        title="Add emergency details"
        description="Optional. You can continue without these details."
        size="sm"
      >
        <div className="space-y-3.5">
          <div>
            <label htmlFor="opt-name" className="block text-sm font-semibold text-navy mb-1">
              Patient name
            </label>
            <input
              id="opt-name"
              type="text"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="If available"
              className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong text-sm text-navy outline-none focus:border-info"
            />
          </div>
          <div>
            <label htmlFor="opt-age" className="block text-sm font-semibold text-navy mb-1">
              Approximate age
            </label>
            <input
              id="opt-age"
              type="text"
              value={patientAge}
              onChange={(e) => setPatientAge(e.target.value)}
              placeholder="If known"
              className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong text-sm text-navy outline-none focus:border-info"
            />
          </div>
          <div>
            <label htmlFor="opt-notes" className="block text-sm font-semibold text-navy mb-1">
              Additional instructions
            </label>
            <textarea
              id="opt-notes"
              rows={3}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="Anything the crew needs to know"
              className="w-full px-3.5 py-2.5 rounded-control border border-border-strong text-sm text-navy outline-none focus:border-info resize-none"
            />
          </div>
          <Button variant="primary" fullWidth onClick={() => setOptionalModalOpen(false)}>
            Done
          </Button>
        </div>
      </Modal>
    </div>
  )
}
