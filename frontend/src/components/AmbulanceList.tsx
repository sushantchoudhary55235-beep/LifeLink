"use client"

import { useCallback, useEffect, useState } from "react"
import { apiFetch, ROUTES } from "@/lib/api"
import type { Ambulance } from "@/lib/types"

interface AmbulanceListProps {
  token?: string
  onStatusChange?: (id: string, status: string) => void
}

export function AmbulanceList({ token, onStatusChange }: AmbulanceListProps) {
  const [ambulances, setAmbulances] = useState<Ambulance[]>([])
  const [loading, setLoading] = useState(true)

  const fetchAmbulances = useCallback(async () => {
    try {
      const data = await apiFetch<Ambulance[]>(
        `${ROUTES.AMBULANCES}?limit=100`,
        { token }
      )
      setAmbulances(data)
    } catch (err) {
      console.error("Failed to fetch ambulances:", err)
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    fetchAmbulances()
  }, [fetchAmbulances])

  const handleStatusChange = (_id: string, _newStatus: string) => {
    if (!onStatusChange) return
    onStatusChange(_id, _newStatus)
  }

  const statusColors: Record<string, string> = {
    available: "bg-green-100 text-green-800",
    assigned: "bg-blue-100 text-blue-800",
    enroute_scene: "bg-yellow-100 text-yellow-800",
    on_scene: "bg-orange-100 text-orange-800",
    transporting: "bg-red-100 text-red-800",
    at_hospital: "bg-purple-100 text-purple-800",
    returning: "bg-cyan-100 text-cyan-800",
    maintenance: "bg-gray-100 text-gray-800",
    out_of_service: "bg-red-200 text-red-900",
  }

  if (loading) {
    return (
      <div className="animate-pulse space-y-2">
        <div className="h-6 bg-gray-200 rounded w-1/4" />
        <div className="h-4 bg-gray-200 rounded w-3/4" />
        <div className="h-4 bg-gray-200 rounded w-2/3" />
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <div className="text-sm font-semibold text-gray-500 uppercase tracking-wider px-2 pb-1">
        Fleet ({ambulances.length})
      </div>
      {ambulances.map((amb) => (
        <div
          key={amb.id}
          className="flex items-center justify-between p-2 rounded border border-gray-200 hover:bg-gray-50"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-sm font-medium text-gray-700 truncate">
              {amb.call_sign}
            </span>
            <span className="text-xs text-gray-400">{amb.vehicle_id}</span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-full ${statusColors[amb.status] ?? "bg-gray-100"}`}
            >
              {amb.status.replace("_", " ")}
            </span>
            {amb.location_lng != null && amb.location_lat != null && (
              <span className="text-xs text-gray-400">
                {amb.location_lng.toFixed(4)}, {amb.location_lat.toFixed(4)}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
