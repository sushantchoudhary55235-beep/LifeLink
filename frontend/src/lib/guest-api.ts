import { apiFetch, ROUTES } from "./api"
import { getGuestAccessToken, getGuestRefreshToken, setGuestTokens, clearGuestTokens } from "./auth"

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

export interface GuestRequestPayload {
  priority?: string
  location_lng: number
  location_lat: number
  address_text?: string
  patient_age?: number
  patient_sex?: string
  chief_complaint?: string
  symptoms?: string[]
  is_dead_unresponsive?: boolean
  idempotency_key?: string
}

export interface GuestRequestResponse {
  id: string
  priority: string
  status: string
  location_lng?: number
  location_lat?: number
  address_text?: string
  created_at?: string
  updated_at?: string
}

function guestToken(): string | null {
  return getGuestAccessToken()
}

export async function createGuestRequest(payload: GuestRequestPayload): Promise<GuestRequestResponse> {
  const token = guestToken()
  return apiFetch<GuestRequestResponse>(ROUTES.GUEST_REQUESTS, {
    method: "POST",
    token: token ?? undefined,
    body: JSON.stringify(payload),
  })
}

export async function fetchGuestRequest(requestId: string): Promise<GuestRequestResponse> {
  const token = guestToken()
  return apiFetch<GuestRequestResponse>(`/api/v1/guest/requests/${requestId}`, {
    token: token ?? undefined,
  })
}

export async function refreshGuestSession(): Promise<boolean> {
  const refreshToken = getGuestRefreshToken()
  if (!refreshToken) return false
  try {
    const response = await fetch(`${API_BASE}/api/v1/auth/guest/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    if (!response.ok) return false
    const data = await response.json()
    if (data.access_token) {
      setGuestTokens(data.access_token, data.refresh_token)
      return true
    }
    return false
  } catch {
    return false
  }
}

export async function revokeGuestSession(): Promise<void> {
  const token = guestToken()
  if (!token) return
  try {
    await fetch(`${API_BASE}/api/v1/auth/guest/sessions/revoke`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    })
  } catch {
    // ignore
  } finally {
    clearGuestTokens()
  }
}

export function hasGuestSession(): boolean {
  return !!getGuestAccessToken()
}
