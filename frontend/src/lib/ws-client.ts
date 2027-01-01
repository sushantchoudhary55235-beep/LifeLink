/**
 * WebSocket client aligned with backend `app/api/v1/websocket.py`.
 * Supports topics: `ambulances` and `requests`.
 * Gracefully reports paused/offline state when backend WebSocket is unreachable.
 *
 * Token resolution is lazy: the token is re-read from storage on every
 * (re)connect so that token refresh or page refresh picks up the latest
 * JWT from the existing authentication system. Connections are never
 * opened when no token is available, so unauthenticated pages do not
 * trigger protected WebSocket requests.
 */

export type WsTopic = "ambulances" | "requests"

export type WsConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "paused"
  | "offline"

export interface WsAmbulanceUpdate {
  type?: string
  id: string
  vehicle_id?: string
  call_sign?: string
  status?: string
  location_lng?: number
  location_lat?: number
  location_updated_at?: string
}

export interface WsClientOptions<T> {
  topic: WsTopic
  token?: string
  onMessage: (payload: T) => void
  onStateChange?: (state: WsConnectionState) => void
  maxRetries?: number
}

export function getTokenFromStorage(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem("lifelink_access_token")
}

function getWsBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL
  if (explicit) return explicit.replace(/\/$/, "")
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
  return api.replace(/^http/, "ws").replace(/\/$/, "")
}

// Resolve the JWT to use for a (re)connect attempt. Prefers an explicitly
// provided token but always falls back to the freshest value in storage.
function resolveToken(provided?: string): string | null {
  if (provided) return provided
  return getTokenFromStorage()
}

export function createTopicSocket<T = WsAmbulanceUpdate>(
  options: WsClientOptions<T>
): { close: () => void; pause: () => void; resume: () => void } {
  const { topic, onMessage, onStateChange, maxRetries = 3 } = options

  let socket: WebSocket | null = null
  let retries = 0
  let closed = false
  let paused = false
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null

  const notify = (state: WsConnectionState) => onStateChange?.(state)

  const connect = () => {
    if (closed || paused || typeof window === "undefined") return

    // Resolve token lazily on every attempt so refresh/page-refresh changes
    // are picked up. Never open a protected connection without a token.
    const token = resolveToken(options.token)
    if (!token) {
      notify("offline")
      return
    }

    notify(retries === 0 ? "connecting" : "reconnecting")
    const params = new URLSearchParams({ topic })
    params.set("token", token)
    const url = `${getWsBaseUrl()}/ws?${params.toString()}`

    try {
      socket = new WebSocket(url)
    } catch {
      notify("offline")
      return
    }

    socket.onopen = () => {
      retries = 0
      notify("connected")
    }

    socket.onmessage = (event) => {
      if (paused) return
      try {
        const data = JSON.parse(event.data) as T
        onMessage(data)
      } catch {
        // Ignore malformed payloads
      }
    }

    socket.onerror = () => {
      // onclose handles reconnect/offline transition
    }

    socket.onclose = () => {
      if (closed || paused) return
      if (retries < maxRetries) {
        retries += 1
        notify("reconnecting")
        const delay = Math.min(1000 * Math.pow(2, retries), 8000)
        reconnectTimer = setTimeout(connect, delay)
      } else {
        notify("offline")
      }
    }
  }

  connect()

  return {
    close: () => {
      closed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      socket?.close()
      socket = null
    },
    pause: () => {
      paused = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      notify("paused")
    },
    resume: () => {
      if (!paused) return
      paused = false
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        retries = 0
        connect()
      } else {
        notify("connected")
      }
    },
  }
}
