import { apiFetch } from "./api"

export interface TrackingRequest {
  id: string
  priority: string
  status: string
  address_text?: string
  patient_info?: Record<string, unknown>
  created_at?: string
  updated_at?: string
  accepted_at?: string
  last_status_change_at?: string
  ambulance_id?: string | null
  ambulance_call_sign?: string | null
  hospital_id?: string | null
  hospital_name?: string | null
  ambulance?: {
    id: string
    call_sign: string
    location_lat?: number | null
    location_lng?: number | null
    status?: string | null
    eta_min?: number | null
  } | null
}

export interface TrackingDispatch {
  id: string
  request_id: string
  ambulance_id: string
  hospital_id?: string | null
  status: string
  request_status: string
  ambulance_status: string
  priority: string
  address_text?: string
  chief_complaint?: string
  request_location_lng?: number
  request_location_lat?: number
  ambulance_call_sign?: string
  ambulance_vehicle_id?: string
  eta_min?: number | null
  ambulance_location_lng?: number
  ambulance_location_lat?: number
  assigned_at?: string
}

export interface TrackingLocation {
  ambulance_id: string
  location_lng: number | null
  location_lat: number | null
  location_updated_at: string | null
  simulated: boolean
  is_simulating: boolean
}

export interface WsLocationUpdate {
  type: string
  ambulance_id: string
  request_id: string
  location_lng: number
  location_lat: number
  timestamp: string
  journey_status: string
  remaining_distance_km: number
  eta_min: number
  simulated: boolean
  route_coords?: [number, number][]
  vehicle_id?: string | null
  pickup_lng?: number
  pickup_lat?: number
  call_sign?: string | null
  driver_name?: string | null
  ambulance_number?: string | null
  stage?: string
  hospital_name?: string | null
}

export async function fetchTrackingRequest(requestId: string): Promise<TrackingRequest> {
  return apiFetch<TrackingRequest>(`/api/v1/emergency-requests/${requestId}`)
}

export async function fetchTrackingDispatch(requestId: string): Promise<TrackingDispatch> {
  return apiFetch<TrackingDispatch>(`/api/v1/dispatch/requests/${requestId}`)
}

export async function fetchTrackingLocation(ambulanceId: string): Promise<TrackingLocation> {
  return apiFetch<TrackingLocation>(`/api/v1/driver/location/${ambulanceId}`)
}

export async function fetchActiveDispatches(): Promise<TrackingDispatch[]> {
  return apiFetch<TrackingDispatch[]>("/api/v1/dispatch/requests")
}

export async function fetchPatientRequests(): Promise<TrackingRequest[]> {
  return apiFetch<TrackingRequest[]>("/api/v1/emergency-requests")
}