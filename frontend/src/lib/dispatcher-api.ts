import { apiFetch } from "./api"

export interface BackendRecommendation {
  ambulance_id: string
  call_sign: string
  eligible: boolean
  distance_km: number | null
  eta_min: number | null
  suitability: {
    availability: boolean
    crew: boolean
    equipment: boolean
  }
  explanation: string
}

export interface BackendRecommendationsResponse {
  request_id: string
  request_location_lng: number | null
  request_location_lat: number | null
  candidates: BackendRecommendation[]
  recommended_ambulance_id: string | null
  no_availability: boolean
  message: string
}

export interface BackendDispatchResponse {
  id: string
  request_id: string
  ambulance_id: string
  hospital_id?: string
  status: string
  request_status: string
  ambulance_status: string
  priority: string
  address_text?: string
  chief_complaint?: string
  is_dead_unresponsive: boolean
  request_location_lng?: number
  request_location_lat?: number
  ambulance_call_sign: string
  ambulance_vehicle_id: string
  ambulance_location_lng?: number
  ambulance_location_lat?: number
  assigned_at: string
}

export interface BackendRequest {
  id: string
  priority: string
  status: string
  location_lng: number
  location_lat: number
  address_text?: string
  chief_complaint?: string
  created_at: string
  updated_at: string
}

export async function fetchEmergencyRequests(): Promise<BackendRequest[]> {
  return apiFetch<BackendRequest[]>("/api/v1/emergency-requests")
}

export async function fetchRecommendations(
  requestId: string
): Promise<BackendRecommendationsResponse> {
  return apiFetch<BackendRecommendationsResponse>(
    `/api/v1/dispatch/requests/${requestId}/recommendations`
  )
}

export async function assignAmbulance(
  requestId: string,
  ambulanceId: string,
  hospitalId?: string
): Promise<BackendDispatchResponse> {
  return apiFetch<BackendDispatchResponse>("/api/v1/dispatch/assign", {
    method: "POST",
    body: JSON.stringify({
      request_id: requestId,
      ambulance_id: ambulanceId,
      hospital_id: hospitalId,
    }),
  })
}

export async function fetchDispatchForRequest(
  requestId: string
): Promise<BackendDispatchResponse> {
  return apiFetch<BackendDispatchResponse>(
    `/api/v1/dispatch/requests/${requestId}`
  )
}
