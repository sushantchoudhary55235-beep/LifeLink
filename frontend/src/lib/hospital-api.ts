import { apiFetch } from "./api"

export interface IncomingEmergency {
  incoming_id: string
  dispatch_id: string
  request_id: string
  hospital_id: string
  readiness_status: string
  readiness_reason: string | null
  eta: string | null
  ward_type: string
  acknowledged_at: string | null
  ready_at: string | null
  priority: string
  chief_complaint: string | null
  ambulance_call_sign: string | null
  ambulance_status: string | null
  ambulance_location_lng: number | null
  ambulance_location_lat: number | null
  simulated: boolean
}

export interface HospitalAcknowledgeResponse {
  dispatch_id: string
  hospital_id: string
  readiness_status: string
  acknowledged_at: string
  message: string
}

export interface HospitalReadinessUpdate {
  dispatch_id: string
  hospital_id: string
  readiness_status: string
  readiness_reason: string | null
  message: string
}

export interface HospitalHandoverComplete {
  dispatch_id: string
  request_id: string
  hospital_id: string
  status: string
  handoff_time: string
  message: string
}

export async function fetchIncomingEmergencies(hospitalId: string): Promise<IncomingEmergency[]> {
  return apiFetch<IncomingEmergency[]>(`/api/v1/hospitals/${hospitalId}/incoming`)
}

export async function acknowledgeIncomingEmergency(
  hospitalId: string,
  dispatchId: string
): Promise<HospitalAcknowledgeResponse> {
  return apiFetch<HospitalAcknowledgeResponse>(
    `/api/v1/hospitals/${hospitalId}/incoming/${dispatchId}/acknowledge`,
    { method: "POST" }
  )
}

export async function updateHospitalReadiness(
  hospitalId: string,
  dispatchId: string,
  status: string,
  reason?: string | null
): Promise<HospitalReadinessUpdate> {
  return apiFetch<HospitalReadinessUpdate>(
    `/api/v1/hospitals/${hospitalId}/incoming/${dispatchId}/readiness`,
    {
      method: "POST",
      body: JSON.stringify({ status, reason }),
    }
  )
}

export async function completeHospitalHandover(
  hospitalId: string,
  dispatchId: string
): Promise<HospitalHandoverComplete> {
  return apiFetch<HospitalHandoverComplete>(
    `/api/v1/hospitals/${hospitalId}/handover/${dispatchId}/complete`,
    { method: "POST" }
  )
}