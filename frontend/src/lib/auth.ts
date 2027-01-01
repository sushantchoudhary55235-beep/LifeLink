const ACCESS_KEY = "lifelink_access_token"
const REFRESH_KEY = "lifelink_refresh_token"
const GUEST_ACCESS_KEY = "lifelink_guest_access_token"
const GUEST_REFRESH_KEY = "lifelink_guest_refresh_token"

export const CANONICAL_ROLES = [
  "PATIENT",
  "DISPATCHER",
  "EMT",
  "HOSPITAL_STAFF",
  "ADMIN",
] as const

export type CanonicalRole = (typeof CANONICAL_ROLES)[number]

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem(ACCESS_KEY)
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem(REFRESH_KEY)
}

export function setTokens(access: string, refresh?: string): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(ACCESS_KEY, access)
  if (refresh) window.localStorage.setItem(REFRESH_KEY, refresh)
}

export function clearTokens(): void {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(ACCESS_KEY)
  window.localStorage.removeItem(REFRESH_KEY)
}

export function getGuestAccessToken(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem(GUEST_ACCESS_KEY)
}

export function getGuestRefreshToken(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem(GUEST_REFRESH_KEY)
}

export function setGuestTokens(access: string, refresh?: string): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(GUEST_ACCESS_KEY, access)
  if (refresh) window.localStorage.setItem(GUEST_REFRESH_KEY, refresh)
}

export function clearGuestTokens(): void {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(GUEST_ACCESS_KEY)
  window.localStorage.removeItem(GUEST_REFRESH_KEY)
}

export interface JwtPayload {
  sub?: string
  role?: string
  exp?: number
  iat?: number
}

export function decodeJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split(".")
    if (parts.length !== 3) return null
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/")
    const decoded =
      typeof window !== "undefined"
        ? window.atob(payload)
        : Buffer.from(payload, "base64").toString("utf8")
    return JSON.parse(decoded) as JwtPayload
  } catch {
    return null
  }
}

export function getRoleFromToken(): string | null {
  const token = getAccessToken()
  if (!token) return null
  return decodeJwt(token)?.role ?? null
}

export function isTokenExpired(token: string, skewSeconds = 5): boolean {
  const payload = decodeJwt(token)
  if (!payload) return true
  if (typeof payload.exp !== "number") return true
  return payload.exp * 1000 <= Date.now() + skewSeconds * 1000
}

export function normalizeRole(role: string | null | undefined): CanonicalRole | null {
  if (!role) return null
  const upper = role.toUpperCase()
  if ((CANONICAL_ROLES as readonly string[]).includes(upper)) {
    return upper as CanonicalRole
  }
  // Legacy aliases used in older UI links. The backend canonical role is EMT.
  if (upper === "DRIVER") return "EMT"
  if (upper === "HOSPITAL") return "HOSPITAL_STAFF"
  return null
}

const ROLE_WORKSPACES: Record<CanonicalRole, string> = {
  PATIENT: "/patient",
  DISPATCHER: "/dispatch",
  EMT: "/driver",
  HOSPITAL_STAFF: "/hospital",
  ADMIN: "/admin",
}

const WORKSPACE_ROLES: Record<string, CanonicalRole> = {
  "/patient": "PATIENT",
  "/emergency": "PATIENT",
  "/track": "PATIENT",
  "/dispatch": "DISPATCHER",
  "/driver": "EMT",
  "/hospital": "HOSPITAL_STAFF",
  "/admin": "ADMIN",
}

export function workspaceForRole(role: CanonicalRole | string | null | undefined): string | null {
  const canonical = normalizeRole(role)
  return canonical ? ROLE_WORKSPACES[canonical] : null
}

export function roleForWorkspace(path: string | null | undefined): CanonicalRole | null {
  if (!path) return null
  const clean = path.split("?")[0].split("#")[0]
  const match = Object.keys(WORKSPACE_ROLES).find(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  )
  return match ? WORKSPACE_ROLES[match] : null
}

export function resolvePostLoginPath(
  role: string | null | undefined,
  requestedPath?: string | null
): string {
  const canonical = normalizeRole(role)
  const home = workspaceForRole(canonical)
  if (!home) return "/patient"
  if (requestedPath && requestedPath.startsWith("/") && !requestedPath.startsWith("//")) {
    if (roleForWorkspace(requestedPath) === canonical) return requestedPath
  }
  return home
}
