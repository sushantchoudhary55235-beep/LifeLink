"use client"

import { useMemo, useState } from "react"
import {
  Crosshair,
  Hospital,
  MapPin,
  Minus,
  PauseCircle,
  Plus,
  RotateCcw,
  Truck,
} from "lucide-react"
import type {
  DemoAmbulance,
  DemoEmergencyRequest,
  DemoHospital,
} from "@/lib/mock-data"

interface SimulatedMapProps {
  ambulances: DemoAmbulance[]
  requests?: DemoEmergencyRequest[]
  hospitals?: DemoHospital[]
  focusRequestId?: string | null
  highlightedAmbulanceId?: string | null
  showControls?: boolean
  showLayerToggles?: boolean
  paused?: boolean
  lastUpdated?: string
  heightClass?: string
  onSelectRequest?: (req: DemoEmergencyRequest) => void
  onSelectAmbulance?: (amb: DemoAmbulance) => void
  compactLabel?: string
}

const ambStatusColor: Record<DemoAmbulance["status"], string> = {
  available: "#16866B",
  assigned: "#2563EB",
  enroute: "#D93645",
  transporting: "#B92C3A",
  offline: "#64748B",
  maintenance: "#64748B",
}

const ambStatusLabel: Record<DemoAmbulance["status"], string> = {
  available: "Available",
  assigned: "Assigned",
  enroute: "En route",
  transporting: "Transporting",
  offline: "Offline",
  maintenance: "Maintenance",
}

export function SimulatedMap({
  ambulances,
  requests = [],
  hospitals = [],
  focusRequestId,
  highlightedAmbulanceId,
  showControls = true,
  showLayerToggles = false,
  paused = false,
  lastUpdated = "09:44",
  heightClass = "h-[360px]",
  onSelectRequest,
  onSelectAmbulance,
  compactLabel,
}: SimulatedMapProps) {
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [showVehicles, setShowVehicles] = useState(true)
  const [showHospitals, setShowHospitals] = useState(true)
  const [showIncidents, setShowIncidents] = useState(true)
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null)

  const focusRequest = useMemo(
    () => requests.find((r) => r.id === focusRequestId) ?? null,
    [requests, focusRequestId]
  )

  const routeInfo = useMemo(() => {
    if (!focusRequest) return null
    const amb = ambulances.find(
      (a) => a.id === (focusRequest.assignedAmbulanceId ?? highlightedAmbulanceId)
    )
    const hosp = hospitals.find((h) => h.id === focusRequest.receivingHospitalId)
    return { req: focusRequest, amb: amb ?? null, hosp: hosp ?? null }
  }, [focusRequest, ambulances, hospitals, highlightedAmbulanceId])

  const handleReset = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setSelectedLabel(null)
  }

  const handleCenterOnActive = () => {
    setZoom(1.18)
    setPan({ x: 0, y: 0 })
  }

  // Build route curve path between two points
  const buildCurve = (ax: number, ay: number, bx: number, by: number) => {
    const mx = (ax + bx) / 2
    const my = (ay + by) / 2 - 28
    return `M ${ax} ${ay} Q ${mx} ${my} ${bx} ${by}`
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-card border border-border bg-[#E9F0F4] select-none ${heightClass}`}
      role="region"
      aria-label="Simulated Juniper District emergency tracking map"
    >
      {/* Screen-reader textual equivalent for accessibility */}
      <p className="sr-only">
        Simulated map of Juniper District. Showing {ambulances.length} ambulances,{" "}
        {hospitals.length} hospitals, and {requests.length} requests. Last updated at{" "}
        {lastUpdated}. {paused ? "Live location updates are paused." : ""}
      </p>

      {/* Interactive SVG Map */}
      <svg
        viewBox="0 0 1000 640"
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g
          transform={`translate(${500 + pan.x}, ${320 + pan.y}) scale(${zoom}) translate(-500, -320)`}
        >
          {/* Base city blocks */}
          <rect x="0" y="0" width="1000" height="640" fill="#EFF3F6" />

          {/* Green parks */}
          <path d="M 85 60 Q 170 40 245 95 L 220 190 Q 145 205 90 165 Z" fill="#D8ECDF" />
          <path d="M 415 110 Q 515 95 570 155 L 545 225 Q 465 245 410 195 Z" fill="#D8ECDF" />
          <path d="M 670 390 Q 750 375 815 430 L 790 520 Q 700 535 655 480 Z" fill="#D8ECDF" />
          <path d="M 110 470 Q 180 445 245 495 L 235 585 Q 150 605 95 560 Z" fill="#D8ECDF" />

          {/* Subtle river / harbor band */}
          <path
            d="M 870 -20 C 835 120 925 220 905 340 C 885 460 955 540 940 660 L 1020 660 L 1020 -20 Z"
            fill="#C8DFEE"
          />
          <path
            d="M -20 580 C 120 565 210 615 360 605 C 520 595 650 635 880 580 L 920 660 L -20 660 Z"
            fill="#C8DFEE"
            opacity="0.65"
          />

          {/* Secondary street grid */}
          <g stroke="#DCE4EC" strokeWidth="4" fill="none">
            <line x1="0" y1="120" x2="900" y2="120" />
            <line x1="0" y1="240" x2="900" y2="240" />
            <line x1="0" y1="360" x2="900" y2="360" />
            <line x1="0" y1="480" x2="900" y2="480" />
            <line x1="160" y1="0" x2="160" y2="640" />
            <line x1="320" y1="0" x2="320" y2="640" />
            <line x1="480" y1="0" x2="480" y2="640" />
            <line x1="640" y1="0" x2="640" y2="640" />
            <line x1="800" y1="0" x2="800" y2="640" />
          </g>

          {/* Main arterial roads */}
          <g stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" fill="none">
            <path d="M -10 295 Q 250 280 480 356 T 910 310" />
            <path d="M 290 -10 Q 310 190 468 356 T 590 650" />
            <path d="M 140 520 Q 390 420 585 215 T 890 140" />
            <path d="M 468 356 L 755 185" />
            <path d="M 620 -10 Q 650 240 645 405 T 730 650" />
          </g>

          {/* Road center dashes */}
          <g stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="6 8" fill="none">
            <path d="M -10 295 Q 250 280 480 356 T 910 310" />
            <path d="M 140 520 Q 390 420 585 215 T 890 140" />
          </g>

          {/* Subtle district labels */}
          <g
            fill="#64748B"
            fontSize="12"
            fontWeight="700"
            letterSpacing="1.8"
            fontFamily="Inter, system-ui, sans-serif"
            opacity="0.72"
          >
            <text x="410" y="395">JUNIPER DISTRICT</text>
            <text x="235" y="185">BIRCH SQUARE</text>
            <text x="690" y="155">CEDAR POINT</text>
            <text x="590" y="280">CLOVER GROVE</text>
            <text x="125" y="405">WESTBRIDGE</text>
            <text x="515" y="510">ASPEN HEIGHTS</text>
          </g>

          {/* Active route polylines */}
          {routeInfo && routeInfo.amb && (
            <>
              {/* Route ambulance → pickup */}
              {routeInfo.req.stage !== "enroute_hospital" &&
                routeInfo.req.stage !== "arrived_hospital" &&
                routeInfo.req.stage !== "handover_completed" && (
                  <path
                    d={buildCurve(
                      routeInfo.amb.point.x,
                      routeInfo.amb.point.y,
                      routeInfo.req.point.x,
                      routeInfo.req.point.y
                    )}
                    fill="none"
                    stroke="#D93645"
                    strokeWidth="4.5"
                    strokeDasharray="10 7"
                    strokeLinecap="round"
                  />
                )}

              {/* Route pickup/ambulance → receiving hospital */}
              {routeInfo.hosp && (
                <path
                  d={buildCurve(
                    routeInfo.req.stage === "enroute_hospital"
                      ? routeInfo.amb.point.x
                      : routeInfo.req.point.x,
                    routeInfo.req.stage === "enroute_hospital"
                      ? routeInfo.amb.point.y
                      : routeInfo.req.point.y,
                    routeInfo.hosp.point.x,
                    routeInfo.hosp.point.y
                  )}
                  fill="none"
                  stroke="#16866B"
                  strokeWidth={routeInfo.req.stage === "enroute_hospital" ? "5" : "3.5"}
                  strokeDasharray={routeInfo.req.stage === "enroute_hospital" ? "none" : "6 8"}
                  strokeLinecap="round"
                  opacity={routeInfo.req.stage === "enroute_hospital" ? 1 : 0.65}
                />
              )}
            </>
          )}

          {/* Hospital markers */}
          {showHospitals &&
            hospitals.map((h) => {
              const color =
                h.diversionStatus === "accepting"
                  ? "#16866B"
                  : h.diversionStatus === "limited"
                    ? "#D97706"
                    : "#B92C3A"
              return (
                <g
                  key={h.id}
                  transform={`translate(${h.point.x}, ${h.point.y})`}
                  className="cursor-pointer"
                  onClick={() => setSelectedLabel(`${h.shortName} · ED ${h.edAvailable} open`)}
                >
                  <circle r="16" fill="#FFFFFF" stroke={color} strokeWidth="2.5" />
                  <path
                    d="M -5 0 H 5 M 0 -5 V 5"
                    stroke={color}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <rect
                    x="-44"
                    y="20"
                    width="88"
                    height="18"
                    rx="9"
                    fill="#FFFFFF"
                    fillOpacity="0.94"
                    stroke="#CBD5E1"
                    strokeWidth="1"
                  />
                  <text
                    textAnchor="middle"
                    y="33"
                    fontSize="10"
                    fontWeight="600"
                    fill="#101D32"
                  >
                    {h.shortName}
                  </text>
                </g>
              )
            })}

          {/* Incident / Request pickup pins */}
          {showIncidents &&
            requests
              .filter((r) => r.stage !== "cancelled" && r.stage !== "handover_completed")
              .map((r) => {
                const isFocus = r.id === focusRequestId
                const pinColor =
                  r.priority === "critical"
                    ? "#B92C3A"
                    : r.priority === "high"
                      ? "#D97706"
                      : "#2563EB"
                return (
                  <g
                    key={r.id}
                    transform={`translate(${r.point.x}, ${r.point.y})`}
                    className="cursor-pointer"
                    onClick={() => {
                      setSelectedLabel(`${r.id} · ${r.category} (${r.address})`)
                      onSelectRequest?.(r)
                    }}
                  >
                    {isFocus && (
                      <circle r="24" fill={pinColor} fillOpacity="0.16" />
                    )}
                    <circle
                      r={isFocus ? "12" : "9"}
                      fill={pinColor}
                      stroke="#FFFFFF"
                      strokeWidth="3"
                    />
                    <circle r="3.5" fill="#FFFFFF" />
                    <rect
                      x="-32"
                      y={isFocus ? "-34" : "-30"}
                      width="64"
                      height="18"
                      rx="6"
                      fill="#101D32"
                    />
                    <text
                      textAnchor="middle"
                      y={isFocus ? "-21" : "-17"}
                      fontSize="10"
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      {r.id}
                    </text>
                  </g>
                )
              })}

          {/* Ambulance markers */}
          {showVehicles &&
            ambulances.map((a) => {
              const color = ambStatusColor[a.status]
              const isHighlighted = a.id === highlightedAmbulanceId
              return (
                <g
                  key={a.id}
                  transform={`translate(${a.point.x}, ${a.point.y})`}
                  className="cursor-pointer"
                  onClick={() => {
                    setSelectedLabel(`${a.callSign} (${a.shortType}) · ${ambStatusLabel[a.status]}`)
                    onSelectAmbulance?.(a)
                  }}
                >
                  {isHighlighted && (
                    <circle r="23" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.5" />
                  )}
                  <rect
                    x="-17"
                    y="-12"
                    width="34"
                    height="24"
                    rx="7"
                    fill={color}
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                  />
                  <text
                    textAnchor="middle"
                    y="4"
                    fontSize="10"
                    fontWeight="700"
                    fill="#FFFFFF"
                  >
                    {a.callSign}
                  </text>
                </g>
              )
            })}
        </g>
      </svg>

      {/* Top-left subtle simulated-map status pill */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 max-w-[calc(100%-64px)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 border border-border px-2.5 py-1 text-[11px] font-semibold text-navy shadow-card">
          <span
            className={`h-2 w-2 rounded-full ${paused ? "bg-warning" : "bg-teal"}`}
            aria-hidden="true"
          />
          {compactLabel ?? "Simulated map"}
          <span className="text-ink-muted font-normal tabular-nums">
            · Updated {lastUpdated}
          </span>
        </span>
        {selectedLabel && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-navy text-white px-2.5 py-1 text-[11px] font-medium shadow-card">
            {selectedLabel}
          </span>
        )}
      </div>

      {/* Paused overlay banner */}
      {paused && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-sm rounded-card bg-warning-50/95 border border-warning-200 px-3 py-2 flex items-center gap-2 shadow-card">
          <PauseCircle className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />
          <div className="text-xs">
            <span className="font-semibold text-warning-800">Location updates are paused.</span>{" "}
            <span className="text-warning-700">Last known position shown ({lastUpdated}).</span>
          </div>
        </div>
      )}

      {/* Optional Layer toggles */}
      {showLayerToggles && (
        <div className="absolute bottom-3 left-3 hidden sm:flex items-center gap-1.5 bg-white/95 border border-border rounded-full p-1 shadow-card">
          <button
            type="button"
            onClick={() => setShowVehicles((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
              showVehicles ? "bg-navy text-white" : "text-ink-secondary hover:bg-surface-app"
            }`}
          >
            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
            Vehicles
          </button>
          <button
            type="button"
            onClick={() => setShowIncidents((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
              showIncidents ? "bg-navy text-white" : "text-ink-secondary hover:bg-surface-app"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Requests
          </button>
          <button
            type="button"
            onClick={() => setShowHospitals((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
              showHospitals ? "bg-navy text-white" : "text-ink-secondary hover:bg-surface-app"
            }`}
          >
            <Hospital className="h-3.5 w-3.5" aria-hidden="true" />
            Hospitals
          </button>
        </div>
      )}

      {/* Map zoom/reset controls */}
      {showControls && (
        <div className="absolute top-3 right-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(2))))}
            aria-label="Zoom in map"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.2).toFixed(2))))}
            aria-label="Zoom out map"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleCenterOnActive}
            aria-label="Focus active route"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset map view"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Subtle legend (bottom-right) */}
      <div className="absolute bottom-3 right-3 hidden md:flex items-center gap-3 rounded-full bg-white/95 border border-border px-3 py-1 text-[11px] font-medium text-ink-secondary shadow-card">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-teal" /> Available
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-info" /> Assigned
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-emergency" /> En route
        </span>
      </div>
    </div>
  )
}
