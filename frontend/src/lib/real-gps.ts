// Optional real GPS helper. Disabled by default; requires backend REAL_GPS_ENABLED=true.
// Never activates without explicit user permission.

export interface RealGpsPosition {
  lng: number
  lat: number
  accuracy: number
  timestamp: number
}

export async function requestRealGpsPermission(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return false
  }
  // Trigger the browser permission prompt by requesting a position.
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve(true),
      () => resolve(false),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  })
}

export function watchRealGps(
  onPosition: (pos: RealGpsPosition) => void,
  onError?: (err: GeolocationPositionError) => void
): number | null {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return null
  }
  return navigator.geolocation.watchPosition(
    (position) => {
      onPosition({
        lng: position.coords.longitude,
        lat: position.coords.latitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp,
      })
    },
    onError,
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
  )
}

export function clearRealGpsWatch(watchId: number | null): void {
  if (watchId !== null && typeof navigator !== "undefined" && "geolocation" in navigator) {
    navigator.geolocation.clearWatch(watchId)
  }
}
