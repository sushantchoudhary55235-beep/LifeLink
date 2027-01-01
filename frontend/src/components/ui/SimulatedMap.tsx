"use client"

import { useEffect, useRef, useState } from "react"
import mapboxgl from "mapbox-gl"
import "mapbox-gl/dist/mapbox-gl.css"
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
import { getMapboxToken, pointToLngLat } from "@/lib/mapbox"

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
  const token = getMapboxToken()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const [ready, setReady] = useState(false)
  const [showVehicles, setShowVehicles] = useState(true)
  const [showHospitals, setShowHospitals] = useState(true)
  const [showIncidents, setShowIncidents] = useState(true)
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null)

  const focusRequest = requests.find((r) => r.id === focusRequestId) ?? null

  // Initialize the Mapbox map once.
  useEffect(() => {
    if (!token || !containerRef.current) return

    mapboxgl.accessToken = token
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [-73.9857, 40.7484],
      zoom: 13,
    })
    if (showControls) {
      map.addControl(new mapboxgl.NavigationControl(), "top-right")
    }
    map.on("load", () => setReady(true))
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // Sync markers whenever data or filters change.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return

    // Remove previous markers.
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    const addMarker = (
      lngLat: [number, number],
      color: string,
      label: string,
      onClick?: () => void
    ) => {
      const el = document.createElement("div")
      el.style.width = "14px"
      el.style.height = "14px"
      el.style.borderRadius = "50%"
      el.style.background = color
      el.style.border = "2px solid #FFFFFF"
      el.style.boxShadow = "0 1px 4px rgba(0,0,0,0.35)"
      el.style.cursor = "pointer"
      if (onClick) el.addEventListener("click", onClick)
      const marker = new mapboxgl.Marker({ element: el })
        .setLngLat(lngLat)
        .setPopup(new mapboxgl.Popup({ offset: 12 }).setText(label))
        .addTo(map)
      markersRef.current.push(marker)
    }

    if (showHospitals) {
      hospitals.forEach((h) => {
        const coords: [number, number] =
          (h as any).lng != null && (h as any).lat != null
            ? [(h as any).lng, (h as any).lat]
            : pointToLngLat(h.point)
        const color =
          h.diversionStatus === "accepting"
            ? "#16866B"
            : h.diversionStatus === "limited"
              ? "#D97706"
              : "#B92C3A"
        addMarker(coords, color, `${h.shortName} · ED ${h.edAvailable} open`, () =>
          setSelectedLabel(`${h.shortName} · ED ${h.edAvailable} open`)
        )
      })
    }

    if (showIncidents) {
      requests
        .filter((r) => r.stage !== "cancelled" && r.stage !== "handover_completed")
        .forEach((r) => {
          const coords = pointToLngLat(r.point)
          const color =
            r.priority === "critical"
              ? "#B92C3A"
              : r.priority === "high"
                ? "#D97706"
                : "#2563EB"
          const isFocus = r.id === focusRequestId
          addMarker(coords, color, `${r.id} · ${r.category} (${r.address})`, () => {
            setSelectedLabel(`${r.id} · ${r.category} (${r.address})`)
            onSelectRequest?.(r)
          })
          if (isFocus) {
            // enlarge last marker
            const last = markersRef.current[markersRef.current.length - 1]
            const el = last?.getElement()
            if (el) {
              el.style.width = "18px"
              el.style.height = "18px"
            }
          }
        })
    }

    if (showVehicles) {
      ambulances.forEach((a) => {
        const coords = pointToLngLat(a.point)
        const color = ambStatusColor[a.status]
        const isHighlighted = a.id === highlightedAmbulanceId
        addMarker(coords, color, `${a.callSign} (${a.shortType})`, () => {
          setSelectedLabel(`${a.callSign} (${a.shortType}) · ${a.status}`)
          onSelectAmbulance?.(a)
        })
        if (isHighlighted) {
          const last = markersRef.current[markersRef.current.length - 1]
          const el = last?.getElement()
          if (el) {
            el.style.boxShadow = "0 0 0 4px rgba(37,99,235,0.25), 0 1px 4px rgba(0,0,0,0.35)"
          }
        }
      })
    }
  }, [
    ready,
    ambulances,
    requests,
    hospitals,
    focusRequestId,
    highlightedAmbulanceId,
    showControls,
    showVehicles,
    showHospitals,
    showIncidents,
    onSelectRequest,
    onSelectAmbulance,
  ])

  // Fit to focus request when present.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !focusRequest) return
    const coords = pointToLngLat(focusRequest.point)
    map.easeTo({ center: coords, zoom: 13.5, duration: 600 })
  }, [ready, focusRequest])

  if (!token) {
    return (
      <div
        className={`relative w-full overflow-hidden rounded-card border border-border bg-[#E9F0F4] flex items-center justify-center ${heightClass}`}
        role="region"
        aria-label="Map unavailable"
      >
        <div className="text-center px-6">
          <p className="text-sm font-semibold text-navy">Map unavailable</p>
          <p className="text-xs text-ink-secondary mt-1">
            Set NEXT_PUBLIC_MAPBOX_TOKEN to render the real Mapbox map.
          </p>
          <p className="text-[11px] text-ink-muted mt-2">
Showing {ambulances.length} ambulances, {hospitals.length} hospitals, {requests.length} requests from the database.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-card border border-border ${heightClass}`}>
      <div className="sr-only">
        Mapbox map. Showing {ambulances.length} ambulances,{" "}
        {hospitals.length} hospitals, and {requests.length} requests. Last updated at {lastUpdated}.{" "}
        {paused ? "Live location updates are paused." : ""}
      </div>
      <div ref={containerRef} className="w-full h-full" />
      {/* Status pill */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 max-w-[calc(100%-64px)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 border border-border px-2.5 py-1 text-[11px] font-semibold text-navy shadow-card">
          <span className={`h-2 w-2 rounded-full ${paused ? "bg-warning" : "bg-teal"}`} />
          {compactLabel ?? "Mapbox map"}
          <span className="text-ink-muted font-normal tabular-nums">· Updated {lastUpdated}</span>
        </span>
        {selectedLabel && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-navy text-white px-2.5 py-1 text-[11px] font-medium shadow-card">
            {selectedLabel}
          </span>
        )}
      </div>
      {paused && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-sm rounded-card bg-warning-50/95 border border-warning-200 px-3 py-2 flex items-center gap-2 shadow-card">
          <PauseCircle className="h-4 w-4 text-warning shrink-0" aria-hidden="true" />
          <div className="text-xs">
            <span className="font-semibold text-warning-800">Location updates are paused.</span>{" "}
            <span className="text-warning-700">Last known position shown ({lastUpdated}).</span>
          </div>
        </div>
      )}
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
      {showControls && (
        <div className="absolute top-3 right-3 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in map"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out map"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (focusRequest) {
                mapRef.current?.easeTo({ center: pointToLngLat(focusRequest.point), zoom: 13.5 })
              }
            }}
            aria-label="Focus active route"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.setCenter([-73.9857, 40.7484])}
            aria-label="Reset map view"
            className="h-10 w-10 rounded-control bg-white/95 border border-border text-navy hover:bg-surface-app flex items-center justify-center shadow-card"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}