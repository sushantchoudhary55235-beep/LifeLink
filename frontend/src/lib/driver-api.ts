import { apiFetch } from "./api"

export interface DriverAssignment {
  dispatch_id: string
  request_id: string
  ambulance_id: string
  ambulance_call_sign: string
  status: string
  request_status: string
  priority: string
  address_text?: string
  chief_complaint?: string
  request_location_lng?: number
  request_location_lat?: number
  ambulance_location_lng?: number
  ambulance_location_lat?: number
  ambulance_location_updated_at?: string
  assigned_at?: string
  simulated: boolean
}

export interface DriverLocationResponse {
  ambulance_id: string
  location_lng: number | null
  location_lat: number | null
  location_updated_at: string | null
  simulated: boolean
  is_simulating: boolean
}

export async function fetchDriverAssignments(): Promise<DriverAssignment[]> {
  return apiFetch<DriverAssignment[]>("/api/v1/driver/assignments")
}

export async function acceptAssignment(requestId: string): Promise<{
  request_id: string
  ambulance_id: string
  status: string
  simulation_started: boolean
  message: string
}> {
  return apiFetch(`/api/v1/driver/assignments/${requestId}/accept`, {
    method: "POST",
  })
}

export async function updateJourneyStatus(
  requestId: string,
  status: string
): Promise<{ request_id: string; status: string; message: string }> {
  return apiFetch(`/api/v1/driver/assignments/${requestId}/status`, {
    method: "POST",
    body: JSON.stringify({ status }),
  })
}

export async function declineAssignment(requestId: string): Promise<{
  request_id: string
  status: string
  message: string
}> {
  return apiFetch(`/api/v1/driver/assignments/${requestId}/decline`, {
    method: "POST",
  })
}

export async function fetchAmbulanceLocation(
  ambulanceId: string
): Promise<DriverLocationResponse> {
  return apiFetch<DriverLocationResponse>(
    `/api/v1/driver/location/${ambulanceId}`
  )
}

export async function publishDriverLocation(payload: {
  lng: number
  lat: number
  timestamp?: number
}): Promise<{
  ambulance_id: string
  location_lng: number
  location_lat: number
  location_updated_at: string
  simulated: boolean
  is_real_gps: boolean
  message: string
}> {
  return apiFetch(`/api/v1/driver/location`, {
    method: "POST",
    body: JSON.stringify({
      lng: payload.lng,
      lat: payload.lat,
      timestamp: payload.timestamp,
    }),
  })
}
