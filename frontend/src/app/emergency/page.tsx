"use client"

import { useState } from "react"
import { apiFetch, ROUTES } from "@/lib/api"
import type { RequestResponse } from "@/lib/types"

// Synthetic preset locations for the demo (no real map/GPS)
const PRESET_LOCATIONS = [
  { label: "Downtown — Main St & 5th Ave", lng: -73.9857, lat: 40.7484 },
  { label: "Midtown — 7th Ave & 42nd St", lng: -73.9855, lat: 40.7565 },
  { label: "Uptown — Central Park West", lng: -73.9740, lat: 40.7930 },
  { label: "East Side — Park Ave & Lexington", lng: -73.9700, lat: 40.7520 },
  { label: "Brooklyn — Atlantic Ave", lng: -73.9850, lat: 40.6890 },
  { label: "Queens — Queens Blvd & 46th St", lng: -73.8400, lat: 40.7250 },
]

export default function EmergencyPage() {
  const [step, setStep] = useState<"location" | "details" | "review">("location")
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<RequestResponse | null>(null)

  // Step 1: Location
  const [selectedLoc, setSelectedLoc] = useState<typeof PRESET_LOCATIONS[0] | null>(null)
  const [customLng, setCustomLng] = useState("")
  const [customLat, setCustomLat] = useState("")

  // Step 2: Details
  const [priority, setPriority] = useState("urgent")
  const [addressText, setAddressText] = useState("")
  const [patientAge, setPatientAge] = useState("")
  const [patientSex, setPatientSex] = useState("unknown")
  const [chiefComplaint, setChiefComplaint] = useState("")
  const [symptoms, setSymptoms] = useState<string[]>([])
  const [newSymptom, setNewSymptom] = useState("")
  const [isDeadUnresponsive, setIsDeadUnresponsive] = useState(false)

  const priorities = [
    { value: "critical", label: "Critical — immediate threat to life", color: "bg-red-600" },
    { value: "urgent", label: "Urgent — serious but not immediately fatal", color: "bg-orange-500" },
    { value: "routine", label: "Routine — non-urgent medical need", color: "bg-blue-500" },
  ]

  const commonSymptoms = [
    "Chest pain",
    "Difficulty breathing",
    "Severe bleeding",
    "Loss of consciousness",
    "Seizure",
    "Severe allergic reaction",
    "Stroke symptoms (facial droop, arm weakness, speech difficulty)",
    "Severe pain",
    "High fever with confusion",
    "Head injury with loss of consciousness",
  ]

  const handleSymptomAdd = () => {
    const s = newSymptom.trim()
    if (s && !symptoms.includes(s)) {
      setSymptoms((prev) => [...prev, s])
      setNewSymptom("")
    }
  }

  const handleSymptomRemove = (s: string) => {
    setSymptoms((prev) => prev.filter((x) => x !== s))
  }

  const handleLocationSelect = (loc: typeof PRESET_LOCATIONS[0]) => {
    setSelectedLoc(loc)
  }

  const useCustomLocation = () => {
    const lng = parseFloat(customLng)
    const lat = parseFloat(customLat)
    if (!isNaN(lng) && !isNaN(lat) && selectedLoc === null) {
      setSelectedLoc({ label: "Custom location", lng, lat })
    }
  }

  const canProceedLocation = () => {
    return selectedLoc != null
  }

  const canProceedDetails = () => {
    return (
      priority &&
      chiefComplaint.trim().length > 0 &&
      patientSex
    )
  }

  const handleSubmit = async () => {
    if (!selectedLoc || !canProceedDetails()) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await apiFetch<RequestResponse>(ROUTES.EMERGENCY_REQUESTS, {
        method: "POST",
        body: JSON.stringify({
          priority,
          location_lng: selectedLoc.lng,
          location_lat: selectedLoc.lat,
          address_text: addressText || selectedLoc.label,
          patient_age: patientAge ? parseInt(patientAge, 10) : undefined,
          patient_sex: patientSex,
          chief_complaint: chiefComplaint,
          symptoms: symptoms.length > 0 ? symptoms : undefined,
          is_dead_unresponsive: isDeadUnresponsive,
        }),
      })
      setResult(res)
      setSubmitted(true)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted && result) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-xl shadow-lg p-8 border border-slate-200">
          <div className="text-center mb-6">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-100 flex items-center justify-center">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Request Received</h1>
            <p className="text-slate-500 mt-2">Your emergency request has been submitted.</p>
          </div>

          <div className="bg-slate-50 rounded-lg p-4 border border-slate-200 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Request ID</span>
              <span className="font-mono text-slate-900">{result.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Priority</span>
              <span className={`font-semibold ${priorityColor(result.priority)}`}>{result.priority}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <span className="font-semibold text-slate-900">{result.status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Location</span>
              <span className="text-slate-900">{result.address_text || `${result.location_lat.toFixed(4)}, ${result.location_lng.toFixed(4)}`}</span>
            </div>
            {result.chief_complaint && (
              <div className="flex justify-between">
                <span className="text-slate-500">Chief complaint</span>
                <span className="text-slate-900">{result.chief_complaint}</span>
              </div>
            )}
          </div>

          <div className="mt-6 bg-amber-50 border border-amber-200 rounded-lg p-4">
            <p className="text-sm text-amber-800 font-medium mb-1">This is a simulated environment.</p>
            <p className="text-xs text-amber-700">In a real deployment, a dispatcher would receive this request immediately and assign an ambulance.</p>
          </div>

          <div className="mt-6 flex gap-3">
            <a
              href="/dispatch"
              className="flex-1 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium px-4 py-2.5 rounded-lg transition-colors text-center"
            >
              View dispatcher queue
            </a>
            <button
              onClick={() => { setSubmitted(false); setResult(null); setStep("location"); setSelectedLoc(null); }}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Submit another
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-red-500 flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round">
                <circle cx="12" cy="12" r="6" fill="#ef4444" stroke="none" />
                <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
              </svg>
            </div>
            <span className="font-semibold text-lg text-slate-900">LifeLink</span>
          </a>
          <span className="text-xs text-slate-400 bg-slate-100 px-2 py-1 rounded">Simulation Mode</span>
        </div>
      </header>

      {/* Progress steps */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-2">
          {(["location", "details", "review"] as const).map((s, i) => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                step === s
                  ? "bg-primary-600 text-white"
                  : i < (["location", "details", "review"] as const).indexOf(step)
                    ? "bg-green-500 text-white"
                    : "bg-slate-200 text-slate-400"
              }`}>
                {i < (["location", "details", "review"] as const).indexOf(step) ? "✓" : i + 1}
              </div>
              <span className={`text-sm font-medium ${step === s ? "text-slate-900" : "text-slate-400 hidden sm:inline"}`}>
                {s === "location" ? "Location" : s === "details" ? "Details" : "Review"}
              </span>
              {i < 2 && <div className={`flex-1 h-0.5 ${i < (["location", "details", "review"] as const).indexOf(step) ? "bg-green-500" : "bg-slate-200"}`} />}
            </div>
          ))}
        </div>
      </div>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {/* Error banner */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-sm text-red-700 font-medium">Submission failed</p>
            <p className="text-xs text-red-600 mt-1">{error}</p>
          </div>
        )}

        {/* Step 1: Location */}
        {step === "location" && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
            <h1 className="text-xl font-bold text-slate-900">Where is the emergency?</h1>
            <p className="text-sm text-slate-500">Select a preset location or enter coordinates. In a real deployment, GPS would auto-detect your position.</p>

            {/* Preset locations */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PRESET_LOCATIONS.map((loc) => (
                <button
                  key={loc.label}
                  onClick={() => handleLocationSelect(loc)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    selectedLoc?.label === loc.label
                      ? "border-primary-600 bg-primary-50 ring-1 ring-primary-600"
                      : "border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  <span className={`text-sm font-medium ${selectedLoc?.label === loc.label ? "text-primary-700" : "text-slate-700"}`}>
                    {loc.label}
                  </span>
                  <span className="text-xs text-slate-400 block mt-0.5">
                    {loc.lat.toFixed(4)}, {loc.lng.toFixed(4)}
                  </span>
                </button>
              ))}
            </div>

            {/* Custom location */}
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-2">Or enter custom coordinates (WGS84)</p>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-xs text-slate-400 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={customLng}
                    onChange={(e) => setCustomLng(e.target.value)}
                    placeholder="-73.9857"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs text-slate-400 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={customLat}
                    onChange={(e) => setCustomLat(e.target.value)}
                    placeholder="40.7484"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none"
                  />
                </div>
                <button
                  onClick={useCustomLocation}
                  className="px-3 py-2 text-sm bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg border border-slate-200 transition-colors"
                >
                  Use
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setStep("details")}
                disabled={!canProceedLocation()}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                Continue
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Details */}
        {step === "details" && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
            <h1 className="text-xl font-bold text-slate-900">Tell us about the emergency</h1>

            {/* Priority */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Priority level</label>
              <div className="grid grid-cols-1 gap-2">
                {priorities.map((p) => (
                  <label
                    key={p.value}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      priority === p.value
                        ? "border-primary-600 bg-primary-50 ring-1 ring-primary-600"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="priority"
                      value={p.value}
                      checked={priority === p.value}
                      onChange={(e) => setPriority(e.target.value)}
                      className="sr-only"
                    />
                    <div className={`w-3 h-3 rounded-full border-2 ${priority === p.value ? "border-primary-600 bg-primary-600" : "border-slate-300"}`} />
                    <span className="text-sm text-slate-700">{p.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Chief complaint */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Chief complaint <span className="text-red-500">*</span></label>
              <input
                type="text"
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder="What is happening? (e.g., chest pain, difficulty breathing)"
                maxLength={500}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none"
              />
              <p className="text-xs text-slate-400 mt-1">{chiefComplaint.length}/500</p>
            </div>

            {/* Patient sex */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Patient sex</label>
              <select
                value={patientSex}
                onChange={(e) => setPatientSex(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none bg-white"
              >
                <option value="unknown">Unknown / not stated</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            {/* Patient age */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Patient age (years)</label>
              <input
                type="number"
                min={0}
                max={150}
                value={patientAge}
                onChange={(e) => setPatientAge(e.target.value)}
                placeholder="e.g., 45"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none"
              />
            </div>

            {/* Symptoms */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Symptoms (optional)</label>
              <div className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={newSymptom}
                  onChange={(e) => setNewSymptom(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleSymptomAdd(); } }}
                  placeholder="Add a symptom..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none"
                />
                <button
                  onClick={handleSymptomAdd}
                  disabled={!newSymptom.trim()}
                  className="px-3 py-2 text-sm bg-slate-100 hover:bg-slate-200 disabled:bg-slate-50 disabled:text-slate-300 text-slate-600 rounded-lg border border-slate-200 transition-colors"
                >
                  Add
                </button>
              </div>
              {commonSymptoms.length > 0 && (
                <div className="mb-2">
                  <p className="text-xs text-slate-400 mb-1">Quick add:</p>
                  <div className="flex flex-wrap gap-1">
                    {commonSymptoms.slice(0, 5).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => { if (!symptoms.includes(s)) setSymptoms((prev) => [...prev, s]) }}
                        className={`text-xs px-2 py-1 rounded-full border transition-colors ${
                          symptoms.includes(s)
                            ? "bg-green-100 border-green-300 text-green-700"
                            : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {symptoms.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {symptoms.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1 text-xs bg-slate-100 border border-slate-200 rounded-full px-2 py-1 text-slate-700"
                    >
                      {s}
                      <button
                        onClick={() => handleSymptomRemove(s)}
                        className="text-slate-400 hover:text-red-500 transition-colors"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                          <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Dead/unresponsive */}
            <label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
              isDeadUnresponsive
                ? "border-red-600 bg-red-50 ring-1 ring-red-600"
                : "border-slate-200 hover:border-slate-300"
            }`}>
              <input
                type="checkbox"
                checked={isDeadUnresponsive}
                onChange={(e) => setIsDeadUnresponsive(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              <div>
                <span className="text-sm font-medium text-slate-700">Patient is unresponsive and not breathing</span>
                <p className="text-xs text-slate-500 mt-0.5">This indicates a cardiac arrest — highest priority response</p>
              </div>
            </label>

            {/* Selected location summary */}
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
              <p className="text-xs text-slate-400 mb-1">Selected location</p>
              <p className="text-sm text-slate-700">{selectedLoc?.label} ({selectedLoc?.lat.toFixed(4)}, {selectedLoc?.lng.toFixed(4)})</p>
            </div>

            <div className="flex justify-between pt-2">
              <button
                onClick={() => setStep("location")}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Back
              </button>
              <button
                onClick={() => setStep("review")}
                disabled={!canProceedDetails()}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                Review and submit
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Review */}
        {step === "review" && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
            <h1 className="text-xl font-bold text-slate-900">Review your request</h1>
            <p className="text-sm text-slate-500">Please check the details before submitting.</p>

            <div className="bg-slate-50 rounded-lg p-4 border border-slate-200 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Location</span>
                <span className="text-slate-900 font-medium">{selectedLoc?.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Coordinates</span>
                <span className="font-mono text-slate-900">{selectedLoc?.lat.toFixed(4)}, {selectedLoc?.lng.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Priority</span>
                <span className={`font-semibold ${priorityColor(priority)}`}>{priority}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Chief complaint</span>
                <span className="text-slate-900">{chiefComplaint}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Patient sex</span>
                <span className="text-slate-900 capitalize">{patientSex}</span>
              </div>
              {patientAge && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Patient age</span>
                  <span className="text-slate-900">{patientAge} years</span>
                </div>
              )}
              {symptoms.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Symptoms</span>
                  <span className="text-slate-900">{symptoms.join(", ")}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Unresponsive / not breathing</span>
                <span className={`font-semibold ${isDeadUnresponsive ? "text-red-600" : "text-slate-400"}`}>
                  {isDeadUnresponsive ? "Yes" : "No"}
                </span>
              </div>
              {addressText && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Address</span>
                  <span className="text-slate-900">{addressText}</span>
                </div>
              )}
            </div>

            {/* Impact note */}
            {isDeadUnresponsive && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <p className="text-sm text-red-700 font-medium">Cardiac arrest detected</p>
                <p className="text-xs text-red-600">This request will be flagged as critical. A dispatcher will see it immediately.</p>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <button
                onClick={() => setStep("details")}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Back
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
              >
                {submitting && (
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {submitting ? "Submitting..." : "Submit emergency request"}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-3xl mx-auto px-4 py-4 text-center text-xs text-slate-400">
          LifeLink — Simulated emergency response platform. No real emergency services are connected.
        </div>
      </footer>
    </div>
  )
}

function priorityColor(priority: string): string {
  switch (priority) {
    case "critical": return "text-red-600"
    case "urgent": return "text-orange-500"
    case "routine": return "text-blue-500"
    default: return "text-slate-600"
  }
}
