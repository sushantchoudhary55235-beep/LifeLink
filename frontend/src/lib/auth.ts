const ACCESS_KEY = "lifelink_access_token"
const REFRESH_KEY = "lifelink_refresh_token"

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
    const decoded = typeof window !== "undefined"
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