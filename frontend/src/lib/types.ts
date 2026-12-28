export type UserRole =
  | "PATIENT"
  | "DISPATCHER"
  | "EMT"
  | "HOSPITAL_STAFF"
  | "ADMIN"
  | "SYSTEM"

export interface User {
  id: string
  email: string
  role: UserRole
  first_name?: string
  last_name?: string
  hospital_id?: string
  is_active: boolean
}

export interface AuthTokens {
  access_token: string
  refresh_token?: string
  token_type: string
  expires_in: number
}

export interface LoginCredentials {
  email: string
  password: string
  role?: UserRole
}

export interface RegisterData {
  email: string
  password: string
  first_name: string
  last_name: string
  phone?: string
  role: UserRole
  hospital_id?: string
}

export type AmbulanceStatus =
  | "available"
  | "assigned"
  | "enroute_scene"
  | "on_scene"
  | "transporting"
  | "at_hospital"
  | "returning"
  | "maintenance"
  | "out_of_service"

export interface Ambulance {
  id: string
  vehicle_id: string
  plate: string
  call_sign: string
  base_station?: string
  status: AmbulanceStatus
  location_lng?: number
  location_lat?: number
  location_updated_at?: string
  capabilities: string[]
  gps_device_id?: string
  max_crew: number
  last_maintenance_at?: string
  next_maintenance_at?: string
  is_active: boolean
  notes?: string
  created_by?: string
  created_at: string
  updated_at: string
}

export interface Dispatch {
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

export interface AvailableAmbulance {
  id: string
  call_sign: string
  vehicle_id: string
  plate: string
  base_station?: string
  capabilities: string[]
  max_crew: number
  location_lng?: number
  location_lat?: number
  gps_device_id?: string
}

export interface RequestResponse {
  id: string
  priority: string
  status: string
  location_lng: number
  location_lat: number
  address_text?: string
  patient_age?: number
  patient_sex?: string
  chief_complaint?: string
  symptoms?: string[]
  is_dead_unresponsive: boolean
  triage_score?: number
  triage_factors?: Record<string, unknown>
  requester_id?: string
  created_by?: string
  created_at: string
  updated_at: string
  cancelled_at?: string
  cancelled_by?: string
  cancellation_reason?: string
  cancellation_note?: string
}
