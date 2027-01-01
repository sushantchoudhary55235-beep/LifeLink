"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { apiFetch, ApiError, ROUTES } from "./api"
import {
  clearTokens,
  decodeJwt,
  getAccessToken,
  getRefreshToken,
  getRoleFromToken,
  isTokenExpired,
  normalizeRole,
  setTokens,
  type CanonicalRole,
} from "./auth"
import { fetchCurrentUser, type UserProfile } from "./user-api"

interface TokenPayload {
  access_token: string
  refresh_token?: string
  token_type?: string
  expires_in?: number
}

interface AuthContextValue {
  user: UserProfile | null
  role: CanonicalRole | null
  loading: boolean
  login: (email: string, password: string, selectedRole?: string) => Promise<UserProfile>
  register: (data: RegisterPayload) => Promise<UserProfile>
  logout: () => Promise<void>
  refreshUser: () => Promise<UserProfile | null>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    const token = getAccessToken()
    if (!token || isTokenExpired(token)) {
      clearTokens()
      setUser(null)
      return null
    }
    try {
      const profile = await fetchCurrentUser()
      setUser(profile)
      return profile
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        clearTokens()
      }
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function restoreSession() {
      const token = getAccessToken()
      if (!token) {
        if (!cancelled) {
          setUser(null)
          setLoading(false)
        }
        return
      }
      if (isTokenExpired(token)) {
        clearTokens()
        if (!cancelled) {
          setUser(null)
          setLoading(false)
        }
        return
      }
      try {
        const profile = await fetchCurrentUser()
        if (!cancelled) setUser(profile)
      } catch {
        clearTokens()
        if (!cancelled) setUser(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    restoreSession()

    const onUnauthorized = () => {
      if (!cancelled) {
        clearTokens()
        setUser(null)
      }
    }
    window.addEventListener("lifelink:unauthorized", onUnauthorized)
    return () => {
      cancelled = true
      window.removeEventListener("lifelink:unauthorized", onUnauthorized)
    }
  }, [])

  const login = useCallback(async (
    email: string,
    password: string,
    selectedRole?: string,
  ): Promise<UserProfile> => {
    const response = await apiFetch<TokenPayload>(ROUTES.LOGIN, {
      method: "POST",
      body: JSON.stringify({ email, password, selected_role: selectedRole }),
    })
    if (!response.access_token) {
      throw new ApiError(500, "The server did not return an access token.")
    }
    setTokens(response.access_token, response.refresh_token)
    try {
      const profile = await fetchCurrentUser()
      setUser(profile)
      return profile
    } catch (err) {
      clearTokens()
      setUser(null)
      throw err
    }
  }, [])

  const register = useCallback(async (data: RegisterPayload): Promise<UserProfile> => {
    const isStaff = data.role && data.role !== "PATIENT"
    const endpoint = isStaff ? ROUTES.REGISTER_STAFF : ROUTES.REGISTER
    const body: Record<string, unknown> = {
      email: data.email,
      password: data.password,
      first_name: data.first_name,
      last_name: data.last_name,
      phone: data.phone || null,
    }
    if (isStaff) {
      body.role = data.role
      if (data.hospital_id) body.hospital_id = data.hospital_id
    }
    const response = await apiFetch<TokenPayload>(endpoint, {
      method: "POST",
      body: JSON.stringify(body),
    })
    if (!response.access_token) {
      throw new ApiError(500, "The server did not return an access token.")
    }
    setTokens(response.access_token, response.refresh_token)
    try {
      const profile = await fetchCurrentUser()
      setUser(profile)
      return profile
    } catch (err) {
      // Registration succeeded. Keep the session token even if the profile
      // request failed transiently; restore a minimal profile so the app
      // does not briefly show an unauthenticated state.
      const decoded = decodeJwt(response.access_token)
      const fallback: UserProfile = {
        id: decoded?.sub ?? "",
        email: data.email,
        role: data.role || "PATIENT",
        first_name: data.first_name,
        last_name: data.last_name,
        phone: data.phone ?? null,
        is_active: true,
        hospital_id: data.hospital_id || null,
      }
      setUser(fallback)
      return fallback
    }
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    const refreshToken = getRefreshToken()
    if (refreshToken) {
      try {
        await apiFetch(ROUTES.LOGOUT, {
          method: "POST",
          body: JSON.stringify({ refresh_token: refreshToken }),
        })
      } catch {
        // Logout must always clear local session state.
      }
    }
    clearTokens()
    setUser(null)
  }, [])

  const role = useMemo<CanonicalRole | null>(() => {
    if (user) return normalizeRole(user.role)
    return normalizeRole(getRoleFromToken())
  }, [user])

  const value = useMemo<AuthContextValue>(
    () => ({ user, role, loading, login, register, logout, refreshUser }),
    [user, role, loading, login, register, logout, refreshUser]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider")
  }
  return context
}

export interface RegisterPayload {
  email: string
  password: string
  first_name: string
  last_name: string
  phone?: string
  role?: string
  hospital_id?: string
}