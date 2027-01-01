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

import { geocodeAddress, lngLatToPoint, getMapboxToken } from "@/lib/mapbox"

import { getGuestAccessToken } from "@/lib/auth"

import { Button } from "@/components/ui/Button"

import PuneRequestMapDynamic from "@/components/ui/PuneRequestMapDynamic"

import { Modal } from "@/components/ui/Modal"

import { AlertBanner } from "@/components/ui/AlertBanner"

import { useToast } from "@/components/ui/Toast"



interface BookingFlowProps {

  onSubmitted: (req: DemoEmergencyRequest) => void

  onCancel?: () => void

  guestMode?: boolean

}



export function BookingFlow({ onSubmitted, onCancel, guestMode = false }: BookingFlowProps) {

  const { showToast } = useToast()



  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)



  // Step 1: Emergency Information

  const [category, setCategory] = useState<string>("Chest pain")

  const [priority, setPriority] = useState<DemoPriority>("critical")

  const [isUnresponsive, setIsUnresponsive] = useState(false)

  const [description, setDescription] = useState("")



  // Step 2: Pickup Information

  const [searchQuery, setSearchQuery] = useState("")

  const [selectedPreset, setSelectedPreset] = useState<PresetAddress>(PRESET_ADDRESSES[0])

  const [customAddress, setCustomAddress] = useState(PRESET_ADDRESSES[0].label)

  const [landmark, setLandmark] = useState(PRESET_ADDRESSES[0].landmark)

  const [geoQuery, setGeoQuery] = useState("")

  const [geoResults, setGeoResults] = useState<{ id: string; label: string; lng: number; lat: number }[]>([])

  const [pickupPin, setPickupPin] = useState<{ lat: number; lng: number } | null>(null)

  const [geocoding, setGeocoding] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [geocodingAddress, setGeocodingAddress] = useState(false)

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
      const data = await res.json()
      if (data && data.address) {
        const a = data.address
        const parts = [a.road, a.suburb, a.city || a.town || a.village].filter(Boolean)
        return parts.length ? parts.join(', ') : (data.display_name || null)
      }
    } catch {}
    return null
  }



  const handleGeocode = async () => {

    if (!geoQuery.trim()) return

    setGeocoding(true)

    setGeoError(null)

    try {

      const results = await geocodeAddress(geoQuery)

      setGeoResults(results)

      if (results.length === 0) setGeoError("No results found.")

    } catch (e) {

      setGeoError(e instanceof Error ? e.message : "Geocoding failed")

      setGeoResults([])

    } finally {

      setGeocoding(false)

    }

  }



  const handleSelectGeocode = (r: { id: string; label: string; lng: number; lat: number }) => {

    const preset: PresetAddress = {

      id: `geo-${r.id}`,

      label: r.label,

      district: "",

      landmark: "Mapbox geocoded location",

      lat: r.lat,

      lng: r.lng,

      point: lngLatToPoint(r.lng, r.lat),

    }

    handleSelectPreset(preset)

    setCustomAddress(r.label)

    setLandmark("Mapbox geocoded location")

  }

  const [locationModalOpen, setLocationModalOpen] = useState(false)

  const [contactPhone, setContactPhone] = useState("(202) 555-0148")

  const [patientCount, setPatientCount] = useState(1)

  const [patientName, setPatientName] = useState("")

  const [patientAge, setPatientAge] = useState("")

  const [additionalNotes, setAdditionalNotes] = useState("")

  const [optionalModalOpen, setOptionalModalOpen] = useState(false)



  // Step 3: Review (no state needed, just display)



  // Step 4: Submission

  const [formError, setFormError] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)

  const [submitted, setSubmitted] = useState(false)

  const [submittedId, setSubmittedId] = useState<string | null>(null)

  const [submitError, setSubmitError] = useState<string | null>(null)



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

    if (!category) {

      setFormError("Choose the option that best describes the situation.")

      return

    }

    setFormError(null)

    setStep(2)

  }



  const goToStep3 = () => {

    if (!customAddress.trim()) {

      setFormError("Enter or select a pickup address before continuing.")

      return

    }

    if (!contactPhone.trim()) {

      setFormError("Provide a callback contact number so the crew or dispatcher can reach you.")

      return

    }

    setFormError(null)

    setStep(3)

  }



  const goToStep4 = () => {

    setFormError(null)

    setStep(4)

  }



  const handleConfirm = async () => {

    if (submitting || submitted) return

    setSubmitting(true)

    setFormError(null)

    setSubmitError(null)

    try {

      const apiPriority =

        isUnresponsive || priority === "critical"

          ? "critical"

          : priority === "high"

            ? "urgent"

            : priority === "standard"

              ? "standard"

              : "low"

      const endpoint = guestMode ? ROUTES.GUEST_REQUESTS : ROUTES.EMERGENCY_REQUESTS

      const guestToken = guestMode ? getGuestAccessToken() : null

      const response = await apiFetch<{ id: string; status: string; created_at: string }>(

        endpoint,

        {

          method: "POST",

          token: guestToken ?? undefined,

          body: JSON.stringify({

            priority: apiPriority,

            location_lng: selectedPreset.lng,

            location_lat: selectedPreset.lat,

            address_text: customAddress.trim(),

            chief_complaint: category,

            symptoms: description ? [description] : undefined,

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

      setSubmittedId(response.id)

      setSubmitted(true)

      showToast("Request received", "success", `${response.id} is awaiting dispatcher review.`)

      onSubmitted(req)

    } catch (err) {

      const msg = err instanceof Error ? err.message : "Failed to submit request."

      setSubmitError(msg)

      setFormError(msg)

      showToast("Submission failed", "error", "Could not reach the backend.")

    } finally {

      setSubmitting(false)

    }

  }



  const handleReset = () => {

    setSubmitted(false)

    setSubmittedId(null)

    setSubmitError(null)

    setFormError(null)

    setStep(1)

  }



  return (

    <div className="max-w-2xl mx-auto space-y-5">

      {/* Step Header & Progress */}

      <div className="bg-white rounded-card border border-border p-4 shadow-card">

        <div className="flex items-center justify-between gap-2 mb-3">

          <div>

            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">

              Step {step} of 4 / {step === 1 ? "Emergency info" : step === 2 ? "Pickup info" : step === 3 ? "Review" : "Confirmation"}

            </p>

            <h2 className="text-xl font-bold text-navy mt-0.5">

              {step === 1

                ? "What happened?"

                : step === 2

                  ? "Where should we go?"

                  : step === 3

                    ? "Review your request"

                    : "Submitting request"}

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

        <div className="grid grid-cols-4 gap-2" aria-label="Booking steps progress">

          {[1, 2, 3, 4].map((n) => (

            <div

              key={n}

              className={`h-1.5 rounded-full transition-colors ${

                n <= step ? "bg-action" : "bg-border"

              }`}

            />

          ))}

        </div>

      </div>



      {formError && !submitted && (

        <AlertBanner tone="error" title="Please check your entry" description={formError} />

      )}



      {/* STEP 1: Emergency Information */}

      {step === 1 && (

        <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-5">

          <p className="text-sm text-ink-secondary">

            Choose what best describes the situation.{" "}

            <strong className="text-navy font-semibold">Categories are not diagnoses.</strong>

          </p>



          <fieldset>

            <legend className="text-sm font-semibold text-navy mb-2">Emergency category *</legend>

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



          <div>

            <label htmlFor="description" className="block text-sm font-semibold text-navy mb-1.5">

              Short description (optional)

            </label>

            <textarea

              id="description"

              rows={2}

              value={description}

              onChange={(e) => setDescription(e.target.value)}

              placeholder="Briefly describe what happened"

              className="w-full px-3.5 py-2.5 rounded-control border border-border-strong text-sm text-navy outline-none focus:border-info resize-none"

            />

          </div>



          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">

            <Button variant="primary" size="lg" fullWidth onClick={goToStep2}>

              Continue to pickup

              <ArrowRight className="h-4 w-4" aria-hidden="true" />

            </Button>

          </div>

        </div>

      )}



      {/* STEP 2: Pickup Information */}

      {step === 2 && (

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



          {/* Pune Map Picker */}
          <div className="rounded-card border border-border bg-surface-app/60 p-3.5 space-y-2.5">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                if (navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition(
                    async (pos) => {
                      const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude }
                      setPickupPin(loc)
                      setGeocodingAddress(true)
                      try {
                        const addr = await reverseGeocode(loc.lat, loc.lng)
                        setCustomAddress(addr || `GPS pickup: ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`)
                      } catch {
                        setCustomAddress(`GPS pickup: ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`)
                      } finally {
                        setGeocodingAddress(false)
                      }
                      setLandmark("GPS location")
                    },
                    (err) => console.warn("Geolocation error", err)
                  )
                }
              }}
              className="justify-start border-dashed"
            >
              <Crosshair className="h-4 w-4 text-teal shrink-0" aria-hidden="true" />
              <span>Use My Location (GPS)</span>
            </Button>

            <p className="text-[11px] font-bold uppercase tracking-wider text-navy">

              Or click the Pune map to drop a pickup pin

            </p>

            <div className="h-[340px] min-h-[340px] rounded-control overflow-hidden">

              <PuneRequestMapDynamic

                mode="picker"

                onSelectLocation={async (loc) => {
                  setPickupPin(loc)
                  if (loc.address) {
                    setCustomAddress(loc.address)
                    setLandmark("Map selection")
                  } else {
                    setCustomAddress(`Pune pickup: ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`)
                    setLandmark("Map selection")
                    setGeocodingAddress(true)
                    try {
                      const addr = await reverseGeocode(loc.lat, loc.lng)
                      if (addr) setCustomAddress(addr)
                    } catch {
                      // keep fallback
                    } finally {
                      setGeocodingAddress(false)
                    }
                  }
                }}

              />

            </div>

            {pickupPin && (
              <p className="text-xs text-ink-secondary">
                Selected: {pickupPin.lat.toFixed(5)}, {pickupPin.lng.toFixed(5)}
                {geocodingAddress && <span className="ml-2 text-blue-600">Fetching address…</span>}
              </p>
            )}

          </div>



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

                placeholder="Search a place"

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



          <div className="rounded-card border border-border bg-surface-app/60 p-3.5 space-y-2.5">

            <div className="flex items-center justify-between gap-2">

              <span className="text-[11px] font-bold uppercase tracking-wider text-navy">

                Search any address

              </span>

              {!getMapboxToken() && (
                <span className="text-[10px] text-ink-muted">Search via OpenStreetMap (Nominatim)</span>
              )}

            </div>

            <div className="flex gap-2">

              <input

                type="text"

                value={geoQuery}

                onChange={(e) => setGeoQuery(e.target.value)}

                onKeyDown={(e) => {

                  if (e.key === "Enter") handleGeocode()

                }}

                placeholder="Search a place in Pune"

                className="flex-1 min-h-[40px] px-3 rounded-control border border-border-strong bg-white text-sm text-navy outline-none focus:border-info"

              />

              <Button variant="secondary" size="sm" onClick={handleGeocode} disabled={geocoding}>

                {geocoding ? "Searching…" : "Search"}

              </Button>

            </div>

            {geoError && <p className="text-xs text-action">{geoError}</p>}

            {geoResults.length > 0 && (

              <div className="space-y-1.5 max-h-40 overflow-y-auto">

                {geoResults.map((r) => (

                  <button

                    key={r.id}

                    type="button"

                    onClick={() => handleSelectGeocode(r)}

                    className="w-full text-left px-3 py-2 rounded-control border border-border bg-white hover:bg-surface-app text-xs"

                  >

                    <span className="font-semibold text-navy">{r.label}</span>

                    <span className="block text-ink-muted tabular-nums">

                      {r.lat.toFixed(5)}, {r.lng.toFixed(5)}

                    </span>

                  </button>

                ))}

              </div>

            )}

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

                Pickup address *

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



          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">

            <div>

              <label htmlFor="contact-phone" className="block text-sm font-semibold text-navy mb-1.5">

                Contact number *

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



      {/* STEP 3: Review */}

      {step === 3 && (

        <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-5">

          <p className="text-sm text-ink-secondary">

            Check your pickup and contact details before sending your request to dispatch.

          </p>



          <div className="divide-y divide-border rounded-card border border-border bg-surface-app/60">

            <div className="p-4 flex items-start justify-between gap-3">

              <div>

                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">

                  Emergency type

                </p>

                <p className="text-sm font-bold text-navy mt-0.5">{category}</p>

                <p className="text-xs text-ink-secondary mt-0.5">

                  Priority: {priority} {isUnresponsive ? "· Unresponsive flagged" : ""}

                </p>

                {description && (

                  <p className="text-xs text-ink-secondary mt-0.5">{description}</p>

                )}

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

                  Pickup location

                </p>

                <p className="text-sm font-bold text-navy mt-0.5">{customAddress}</p>

                {landmark && <p className="text-xs text-ink-secondary mt-0.5">{landmark}</p>}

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

                <p className="text-xs text-ink-secondary mt-0.5">{patientCount} patient(s)</p>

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



          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1 sticky bottom-0 z-20 bg-white/90 backdrop-blur p-3 rounded-xl">
            <Button variant="secondary" size="lg" onClick={() => setStep(2)} className="sm:w-32">

              <ArrowLeft className="h-4 w-4" aria-hidden="true" />

              Back

            </Button>

            <Button

              variant="emergency"

              size="lg"

              fullWidth

              onClick={goToStep4}

            >

              Continue to submit

              <ArrowRight className="h-4 w-4" aria-hidden="true" />

            </Button>

          </div>

        </div>

      )}



      {/* STEP 4: Submission and Confirmation */}

      {step === 4 && (

        <div className="bg-white rounded-card border border-border p-5 shadow-card space-y-5">

          {submitError && (

            <AlertBanner

              tone="error"

              title="Submission failed"

              description={submitError}

            />

          )}



          {!submitted && !submitting && (

            <>

              <p className="text-sm text-ink-secondary">

                Ready to submit your emergency request. Click the button below to send it to dispatch.

              </p>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">

                <Button variant="secondary" size="lg" onClick={() => setStep(3)} className="sm:w-32">

                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />

                  Back

                </Button>

                <Button

                  variant="emergency"

                  size="lg"

                  fullWidth

                  loading={submitting}

                  onClick={handleConfirm}

                  disabled={submitting}

                >

                  Confirm emergency request

                </Button>

              </div>

            </>

          )}



          {submitting && (

            <div className="text-center py-8">

              <p className="text-sm text-ink-secondary">Submitting your request…</p>

            </div>

          )}



          {submitted && submittedId && (

            <div className="space-y-4">

              <AlertBanner

                tone="success"

                title="Request submitted"

                description={`Your request ${submittedId} has been received and is awaiting dispatcher review.`}

              />

              <div className="flex flex-col sm:flex-row gap-2.5">

                <Button

                  variant="primary"

                  size="lg"

                  fullWidth

                  onClick={() => {

                    onSubmitted({

                      id: submittedId,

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

                      submittedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),

                      updatedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),

                      timeline: [],

                    })

                  }}

                >

                  View request

                </Button>

                <Button variant="secondary" size="lg" fullWidth onClick={handleReset}>

                  Submit another

                </Button>

              </div>

            </div>

          )}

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

