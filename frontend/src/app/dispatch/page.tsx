"use client"

import { useEffect, useState } from "react"
import { apiFetch, ROUTES } from "@/lib/api"
import type { Ambulance, Dispatch, RequestResponse, AvailableAmbulance } from "@/lib/types"
import { AmbulanceList } from "@/components/AmbulanceList"
import { AmbulanceMap } from "@/components/AmbulanceMap"

export default function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const [token, setToken] = useState<string | null>(null)
  const [requests, setRequests] = useState<RequestResponse[]>([])
  const [ambulances, setAmbulances] = useState<Ambulance[]>([])
  const [dispatches, setDispatches] = useState<Dispatch[]>([])
  const [availableAmbulances, setAvailableAmbulances] = useState<AvailableAmbulance[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRequest, setSelectedRequest] = useState<RequestResponse | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [assignError, setAssignError] = useState<string | null>(null)

  useEffect(() => {
    searchParams.then((params) => setToken(params.token ?? null))
  }, [searchParams])

  const fetchDashboard = async () => {
    if (!token) return
    try {
      const [reqData, ambData, dispData, availData] = await Promise.all([
        apiFetch<RequestResponse[]>(
          `${ROUTES.EMERGENCY_REQUESTS}?limit=50&status=pending`,
          { token }
        ),
        apiFetch<Ambulance[]>(
          `${ROUTES.AMBULANCES}?limit=100`,
          { token }
        ),
        apiFetch<Dispatch[]>(
          `${ROUTES.DISPATCH_REQUESTS}?limit=50`,
          { token }
        ),
        apiFetch<AvailableAmbulance[]>(
          `${ROUTES.DISPATCH_AVAILABLE_AMBULANCES}?limit=50`,
          { token }
        ),
      ])
      setRequests(reqData)
      setAmbulances(ambData)
      setDispatches(dispData)
      setAvailableAmbulances(availData)
    } catch (err) {
      console.error("Failed to fetch dashboard:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (token) fetchDashboard()
  }, [token])

  const handleRequestClick = (req: RequestResponse) => {
    setSelectedRequest(req)
    setAssignError(null)
  }

  const handleAssign = async (ambulanceId: string) => {
    if (!selectedRequest || !token) return
    setAssigning(true)
    setAssignError(null)
    try {
      await apiFetch(ROUTES.DISPATCH_ASSIGN, {
        method: "POST",
        token,
        body: JSON.stringify({
          request_id: selectedRequest.id,
          ambulance_id: ambulanceId,
        }),
      })
      setSelectedRequest(null)
      fetchDashboard()
    } catch (err: unknown) {
      setAssignError(err instanceof Error ? err.message : String(err))
    } finally {
      setAssigning(false)
    }
  }

  const handleStatusChange = (_ambulanceId: string, _newStatus: string) => {
    fetchDashboard()
  }

  const pendingCount = requests.length
  const activeDispatchCount = dispatches.length

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col">
      <header className="border-b border-gray-700 px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">Dispatcher Console</h1>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-gray-400">
            <span className="text-red-400 font-semibold">{pendingCount}</span> pending
          </span>
          <span className="text-gray-400">
            <span className="text-blue-400 font-semibold">{activeDispatchCount}</span> active
          </span>
          <div className="text-xs text-gray-500">LifeLink · SIREN</div>
        </div>
      </header>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-pulse text-gray-400">Loading dashboard...</div>
        </div>
      ) : (
        <div className="flex-1 flex gap-4 p-4">
          {/* Left panel: request queue + assignment */}
          <div className="w-80 bg-gray-800 rounded border border-gray-700 flex flex-col overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-700 bg-gray-900">
              <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
                Request Queue
              </h2>
              <span className="ml-auto text-xs text-gray-500">{pendingCount} pending</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {requests.length === 0 ? (
                <div className="text-sm text-gray-500 text-center py-8">
                  No pending requests
                </div>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.id}
                    onClick={() => handleRequestClick(req)}
                    className={`p-2 mb-1 rounded border cursor-pointer transition-colors ${
                      selectedRequest?.id === req.id
                        ? "border-blue-500 bg-blue-900/30"
                        : "border-gray-700 hover:bg-gray-700"
                    }`}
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
                      <span className={statusBadgeClass(req.status)}>
                        {req.status.replace("_", " ")}
                      </span>
                      {req.is_dead_unresponsive && (
                        <span className="ml-2 text-xs text-red-400 font-semibold">
                          ⚠️ Cardiac arrest
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Assignment panel */}
            {selectedRequest && (
              <div className="border-t border-gray-700 bg-gray-900 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-gray-300 uppercase">
                    Assign ambulance to #{selectedRequest.id.slice(0, 8)}
                  </h3>
                  <button
                    onClick={() => setSelectedRequest(null)}
                    className="text-xs text-gray-400 hover:text-gray-200"
                  >
                    Cancel
                  </button>
                </div>

                <div className="text-xs text-gray-400 space-y-1">
                  <p>{selectedRequest.address_text ?? "No address"}</p>
                  <p>{selectedRequest.chief_complaint ?? "No complaint"}</p>
                </div>

                {assignError && (
                  <div className="text-xs text-red-400 bg-red-900/30 px-2 py-1 rounded">
                    {assignError}
                  </div>
                )}

                <div className="text-xs text-gray-400 mb-1">
                  Available ambulances ({availableAmbulances.length})
                </div>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {availableAmbulances.length === 0 ? (
                    <div className="text-xs text-gray-500 italic">
                      No ambulances available
                    </div>
                  ) : (
                    availableAmbulances.map((amb) => (
                      <div
                        key={amb.id}
                        className="flex items-center justify-between p-1.5 rounded bg-gray-800 hover:bg-gray-700"
                      >
                        <div className="text-xs">
                          <span className="font-mono text-blue-300">
                            {amb.call_sign}
                          </span>
                          <span className="text-gray-500 ml-1">
                            {amb.vehicle_id}
                          </span>
                          {amb.capabilities.length > 0 && (
                            <span className="text-gray-600 ml-1">
                              [{amb.capabilities.join(", ")}]
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => handleAssign(amb.id)}
                          disabled={assigning}
                          className="text-xs bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-2 py-0.5 rounded transition-colors"
                        >
                          {assigning ? "..." : "Assign"}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Center: map + dispatches */}
          <div className="flex-1 flex flex-col gap-4 min-w-0">
            <div className="h-64 bg-gray-800 rounded border border-gray-700 overflow-hidden">
              <AmbulanceMap ambulances={ambulances} />
            </div>

            {/* Active dispatches */}
            <div className="bg-gray-800 rounded border border-gray-700 overflow-hidden">
              <div className="px-4 py-2 border-b border-gray-700 bg-gray-900">
                <h2 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">
                  Active Dispatches
                </h2>
                <span className="ml-auto text-xs text-gray-500">{activeDispatchCount} active</span>
              </div>
              <div className="overflow-y-auto max-h-48">
                {dispatches.length === 0 ? (
                  <div className="text-sm text-gray-500 text-center py-6">
                    No active dispatches
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="bg-gray-900 text-gray-400 uppercase tracking-wider sticky top-0">
                      <tr>
                        <th className="px-4 py-2 text-left">Request</th>
                        <th className="px-4 py-2 text-left">Ambulance</th>
                        <th className="px-4 py-2 text-left">Priority</th>
                        <th className="px-4 py-2 text-left">Status</th>
                        <th className="px-4 py-2 text-left">Address</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-700">
                      {dispatches.map((d) => (
                        <tr key={d.id} className="hover:bg-gray-700">
                          <td className="px-4 py-2 font-mono text-blue-300">
                            {d.request_id.slice(0, 8)}
                          </td>
                          <td className="px-4 py-2">
                            <span className="font-mono text-green-300">
                              {d.ambulance_call_sign}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            <span className={priorityClass(d.priority)}>
                              {d.priority}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            <span className={dispatchStatusClass(d.status)}>
                              {d.status.replace("_", " ")}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-gray-400 max-w-32 truncate">
                            {d.address_text ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>

          {/* Right panel: fleet */}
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

function statusBadgeClass(status: string): string {
  switch (status) {
    case "pending":
      return "bg-yellow-500 text-black"
    case "assigned":
      return "bg-blue-500 text-white"
    case "enroute_scene":
      return "bg-orange-500 text-white"
    case "on_scene":
      return "bg-red-500 text-white"
    case "transporting":
      return "bg-purple-500 text-white"
    case "at_hospital":
      return "bg-cyan-500 text-white"
    case "closed":
      return "bg-gray-500 text-white"
    case "cancelled":
      return "bg-red-700 text-white"
    default:
      return "bg-gray-500 text-white"
  }
}

function dispatchStatusClass(status: string): string {
  switch (status) {
    case "assigned":
      return "bg-blue-500 text-white"
    case "enroute_scene":
      return "bg-orange-500 text-white"
    case "on_scene":
      return "bg-red-500 text-white"
    case "transporting":
      return "bg-purple-500 text-white"
    case "at_hospital":
      return "bg-cyan-500 text-white"
    case "completed":
      return "bg-green-500 text-white"
    case "cancelled":
      return "bg-red-700 text-white"
    default:
      return "bg-gray-500 text-white"
  }
}
