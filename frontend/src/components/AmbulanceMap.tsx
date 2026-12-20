"use client"

import { useEffect, useRef, useState } from "react"
import type { Ambulance } from "@/lib/types"

interface AmbulanceMapProps {
  ambulances: Ambulance[]
}

export function AmbulanceMap({ ambulances }: AmbulanceMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<mapboxgl.Map | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    import("mapbox-gl").then((mod) => {
      const mb = mod.default
      if (!mapRef.current) return

      mb.accessToken = ""
      const mapInstance = new mb.Map({
        container: mapRef.current,
        style: "mapbox://styles/mapbox/dark-v10",
        center: [-73.9857, 40.7484],
        zoom: 12,
      })
      mapInstance.addControl(new mb.NavigationControl(), "top-right")
      setMap(mapInstance)
      mapInstance.on("load", () => setLoaded(true))
    })
  }, [])

  useEffect(() => {
    if (!map) return
    import("mapbox-gl").then((mod) => {
      const { Marker } = mod.default
      ambulances.forEach((amb) => {
        if (amb.location_lng == null || amb.location_lat == null) return
        const el = document.createElement("div")
        el.className = `w-6 h-6 rounded-full border-2 border-white shadow-md ${colorForStatus(amb.status)}`
        el.title = `${amb.call_sign} — ${amb.status}`
        const marker = new Marker({ element: el })
          .setLngLat([amb.location_lng, amb.location_lat])
          .addTo(map)
      })
    })
  }, [map, ambulances])

  return (
    <div>
      {!loaded && mapRef.current && (
        <div
          ref={mapRef}
          className="animate-pulse h-full w-full bg-gray-800 rounded flex items-center justify-center"
        >
          <span className="text-gray-400">Loading map...</span>
        </div>
      )}
      {!mapRef.current && <div ref={mapRef} className="h-full w-full rounded border border-gray-700" />}
    </div>
  )
}

function colorForStatus(status: string): string {
  switch (status) {
    case "available":
      return "bg-green-500"
    case "assigned":
      return "bg-blue-500"
    case "enroute_scene":
      return "bg-yellow-500"
    case "on_scene":
      return "bg-orange-500"
    case "transporting":
      return "bg-red-500"
    case "at_hospital":
      return "bg-purple-500"
    case "returning":
      return "bg-cyan-500"
    case "maintenance":
      return "bg-gray-500"
    case "out_of_service":
      return "bg-red-700"
    default:
      return "bg-gray-500"
  }
}
