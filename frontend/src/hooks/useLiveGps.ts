import { useEffect, useRef, useState } from "react"
import { getAccessToken } from "@/lib/auth"

interface UseLiveGpsOptions {
  apiBase: string
  ambulanceId: string | null
  enabled: boolean
  minIntervalMs?: number
}

export function useLiveGps({
  apiBase,
  ambulanceId,
  enabled,
  minIntervalMs = 3000,
}: UseLiveGpsOptions) {
  const [status, setStatus] = useState<"idle" | "live" | "error" | "unsupported">("idle")
  const [error, setError] = useState<string | null>(null)
  const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number } | null>(null)
  const lastSentAt = useRef<number>(0)

  useEffect(() => {
    if (!enabled || !ambulanceId) {
      setStatus("idle")
      return
    }

    if (!("geolocation" in navigator)) {
      setStatus("unsupported")
      setError("Is browser mein geolocation support nahi hai.")
      return
    }

    setError(null)

    const watchId = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now()
        if (now - lastSentAt.current < minIntervalMs) return
        lastSentAt.current = now

        const lat = pos.coords.latitude
        const lng = pos.coords.longitude
        setLastCoords({ lat, lng })

        const token = getAccessToken() ?? ""
        try {
          const res = await fetch(`${apiBase}/api/v1/ambulances/${ambulanceId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              location_lat: lat,
              location_lng: lng,
              source: "real",
            }),
          })

          if (!res.ok) {
            setStatus("error")
            setError(`PATCH failed (${res.status})`)
            return
          }
          setStatus("live")
        } catch {
          setStatus("error")
          setError("Network error while sending GPS.")
        }
      },
      (err) => {
        setStatus("error")
        setError(err.message || "Location permission denied/timeout.")
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 10000,
      }
    )

    return () => navigator.geolocation.clearWatch(watchId)
  }, [apiBase, ambulanceId, enabled, minIntervalMs])

  return { status, error, lastCoords }
}