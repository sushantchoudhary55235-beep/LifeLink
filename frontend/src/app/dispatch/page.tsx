"use client"

import { useEffect, useState } from "react"
import { apiFetch, ROUTES } from "@/lib/api"
import type { Ambulance, RequestResponse } from "@/lib/types"
import { AmbulanceList } from "@/components/AmbulanceList"
import { AmbulanceMap } from "@/components/AmbulanceMap"
export default function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const [token, setToken] = useState<string | null>(null)
  const [requests, setRequests] = useState<RequestResponse[]>([])
  const [ambulances, setAmbulances] = useState<Ambulance[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    searchParams.then((params) => setToken(params.token ?? null))
  }, [searchParams])

  const fetchDashboard = async () => {
    if (!token) return
    try {
      const [reqData, ambData] = await Promise.all([
        apiFetch<RequestResponse[]>(
          `${ROUTES.EMERGENCY_REQUESTS}?limit=50`,
          { token }
        ),
        apiFetch<Ambulance[]>(
          `${ROUTES.AMBULANCES}?limit=100`,
          { token }
        ),
      ])
      setRequests(reqData)
      setAmbulances(ambData)
    } catch (err) {
      console.error("Failed to fetch dashboard:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (token) fetchDashboard()
  }, [token])

  const handleStatusChange = (ambulanceId: string, newStatus: string) => {
    fetchDashboard()
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <header className="border-b border-gray-700 px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">Dispatcher Console</h1>
        <div className="text-sm text-gray-400">LifeLink · SIREN</div>
      </header>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-pulse text-gray-400">Loading dashboard...</div>
        </div>
      ) : (
        <div className="flex-1 flex gap-4 p-4">
          {/* Left panel: request queue */}
          <div className="w-80 bg-gray-800 rounded border border-gray-700 flex flex-col overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-700 bg-gray-900">
              <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
                Request Queue
              </h2>
              <span className="ml-auto text-xs text-gray-500">{requests.length} active</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {requests.length === 0 ? (
                <div className="text-sm text-gray-500 text-center py-8">
                  No active requests
                </div>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.id}
                    className="p-2 mb-1 rounded border border-gray-700 hover:bg-gray-700"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-gray-400">
                        #{req.id.slice(0, 8)}
                      </span>
                      <span
                        className={`text-xs font-medium px-1.5 py-0.5 rounded-full ${
                          priorityClass(req.priority)
                        }`}
                      >
                        {req.priority}
                      </span>
                    </div>
                    <div className="text-sm mt-1">
                      {req.address_text ?? "No address"}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">
                      {req.chief_complaint ?? "No complaint"}
                    </div>
                    <div className="text-xs mt-1">
                      <span className="statusBadge">{req.status}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Center: map */}
          <div className="flex-1 flex flex-col gap-4 min-w-0">
            <div className="h-64 bg-gray-800 rounded border border-gray-700 overflow-hidden">
              <AmbulanceMap ambulances={ambulances} />
            </div>

            {/* Right panel: ambulance list */}
            <div className="w-80 bg-gray-800 rounded border border-gray-700 flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-gray-700 bg-gray-900">
                <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
                  Fleet
                </h2>
                <span className="ml-auto text-xs text-gray-500">
                  {ambulances.filter((a) => a.status === "available").length} available
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-2">
                <AmbulanceList
                  token={token ?? undefined}
                  onStatusChange={handleStatusChange}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function priorityClass(priority: string): string {
  switch (priority) {
    case "critical":
      return "bg-red-500 text-white"
    case "urgent":
      return "bg-orange-500 text-white"
    case "standard":
      return "bg-yellow-500 text-white"
    case "low":
      return "bg-green-500 text-white"
    default:
      return "bg-gray-500 text-white"
  }
}
