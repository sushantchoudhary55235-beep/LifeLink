import { clearTokens } from "./auth"

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, message: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.detail = message
  }
}

interface FetchOptions extends RequestInit {
  token?: string
}

const AUTH_ENDPOINTS = ["/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/register/staff", "/api/v1/auth/refresh"]

function extractErrorDetail(body: unknown, status: number): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail?: unknown }).detail
    if (typeof detail === "string" && detail.trim()) return detail
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => {
          if (item && typeof item === "object" && "msg" in item) {
            const msg = String((item as { msg?: unknown }).msg ?? "")
            const loc = Array.isArray((item as { loc?: unknown }).loc)
              ? (item as { loc: unknown[] }).loc.filter((p) => typeof p === "string").join(".")
              : ""
            return loc ? `${loc}: ${msg}` : msg
          }
          return typeof item === "string" ? item : ""
        })
        .filter(Boolean)
      if (messages.length > 0) return messages.join(". ")
    }
  }
  if (status === 401) return "Your session is invalid or has expired. Sign in again."
  if (status === 403) return "You do not have permission to do that."
  return `Request failed: ${status}`
}

function notifyUnauthorized(path: string): void {
  if (typeof window === "undefined") return
  if (AUTH_ENDPOINTS.some((endpoint) => path.startsWith(endpoint))) return
  clearTokens()
  window.dispatchEvent(new Event("lifelink:unauthorized"))
}

export async function apiFetch<T = unknown>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const { token, ...fetchOptions } = options

  const storedToken =
    typeof window !== "undefined"
      ? window.localStorage.getItem("lifelink_access_token")
      : null
  const effectiveToken = token ?? storedToken

  const headers: HeadersInit = {
    ...fetchOptions.headers,
    "Content-Type": "application/json",
  }

  if (effectiveToken) {
    ;(headers as Record<string, string>)["Authorization"] = `Bearer ${effectiveToken}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers,
    })
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.")
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const detail = extractErrorDetail(body, response.status)
    if (response.status === 401) {
      notifyUnauthorized(path)
    }
    throw new ApiError(response.status, detail)
  }

  if (response.status === 204) {
    return undefined as T
  }

  const text = await response.text()
  if (!text) return undefined as T
  try {
    return JSON.parse(text) as T
  } catch {
    return undefined as T
  }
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
  REGISTER_STAFF: "/api/v1/auth/register/staff",
  GUEST_SESSION_CREATE: "/api/v1/auth/guest/sessions",
  GUEST_REFRESH: "/api/v1/auth/guest/refresh",
  GUEST_REVOKE: "/api/v1/auth/guest/sessions/revoke",
  GUEST_CONVERT: "/api/v1/auth/guest/convert-account",
  GUEST_REQUESTS: "/api/v1/guest/requests",
  VERIFY_EMAIL: "/api/v1/auth/verify-email",
  RESEND_VERIFICATION: "/api/v1/auth/resend-verification",
  REFRESH: "/api/v1/auth/refresh",
  LOGOUT: "/api/v1/auth/logout",
  USERS_ME: "/api/v1/users/me",
  AMBULANCES: "/api/v1/ambulances",
  HOSPITALS: "/api/v1/hospitals",
  EMERGENCY_REQUESTS: "/api/v1/emergency-requests",
  DISPATCHES: "/api/v1/dispatches",
  DISPATCH_ASSIGN: "/api/v1/dispatch/assign",
  DISPATCH_REQUESTS: "/api/v1/dispatch/requests",
  DISPATCH_AVAILABLE_AMBULANCES: "/api/v1/dispatch/ambulances/available",
  DISPATCH_RECOMMENDATIONS: "/api/v1/dispatch/requests",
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
