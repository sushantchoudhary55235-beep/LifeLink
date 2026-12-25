const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

interface FetchOptions extends RequestInit {
  token?: string
}

export async function apiFetch<T = unknown>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const { token, ...fetchOptions } = options

  const headers: HeadersInit = {
    ...fetchOptions.headers,
    "Content-Type": "application/json",
  }

  if (token) {
    ;(headers as Record<string, string>)["Authorization"] = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...fetchOptions,
    headers,
  })

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.detail?.toString() ?? `Request failed: ${response.status}`)
  }

  return response.json()
}

export function getApiUrl(path: string): string {
  return `${API_BASE}${path}`
}

export const ROUTES = {
  HEALTH: "/health",
  HEALTH_LIVE: "/health/live",
  HEALTH_READY: "/health/ready",
  LOGIN: "/api/v1/auth/login",
  REGISTER: "/api/v1/auth/register",
  USERS_ME: "/api/v1/users/me",
  AMBULANCES: "/api/v1/ambulances",
  HOSPITALS: "/api/v1/hospitals",
  EMERGENCY_REQUESTS: "/api/v1/emergency-requests",
  DISPATCHES: "/api/v1/dispatches",
  DISPATCH_ASSIGN: "/api/v1/dispatch/assign",
  DISPATCH_REQUESTS: "/api/v1/dispatch/requests",
  DISPATCH_AVAILABLE_AMBULANCES: "/api/v1/dispatch/ambulances/available",
  WS_STATUS: "/ws/status",
} as const

export interface AmbulancePayload {
  id: string
  vehicle_id: string
  call_sign: string
  status: string
  location_lng: number
  location_lat: number
  location_updated_at: string
}
