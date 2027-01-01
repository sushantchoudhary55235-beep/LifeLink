// Mapbox helpers for real map rendering and geocoding.
// Mapbox is the single map provider. The token is read from the public env var.

export function getMapboxToken(): string | null {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  if (!token || token === "your-mapbox-token") return null
  return token
}

// Convert the legacy normalized canvas point (0..1000, 0..640) to lng/lat.
export function pointToLngLat(point: { x: number; y: number }): [number, number] {
  const x = Math.min(1000, Math.max(0, point.x))
  const y = Math.min(640, Math.max(0, point.y))
  const lng = -73.994 + ((x - 220) / (645 - 220)) * (-73.97 - -73.994)
  const lat = 40.741 + ((y - 470) / (245 - 470)) * (40.752 - 40.741)
  return [lng, lat]
}

// Convert lng/lat back to the legacy canvas point.
export function lngLatToPoint(lng: number, lat: number): { x: number; y: number } {
  const x = 220 + ((lng - -73.994) / (-73.97 - -73.994)) * (645 - 220)
  const y = 470 + ((lat - 40.741) / (40.752 - 40.741)) * (245 - 470)
  return { x, y }
}

export interface GeocodeResult {
  id: string
  label: string
  lng: number
  lat: number
}

export async function geocodeAddress(query: string): Promise<GeocodeResult[]> {
  if (!query.trim()) return []

  const token = getMapboxToken()
  if (token) {
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
      query
    )}.json?access_token=${token}&limit=5&proximity=73.8567,18.5204`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Geocoding failed (${res.status})`)
    const data = await res.json()
    const features = Array.isArray(data?.features) ? data.features : []
    return features.map((f: any) => ({
      id: String(f.id),
      label: String(f.place_name ?? f.text ?? query),
      lng: Number(f.center?.[0]),
      lat: Number(f.center?.[1]),
    }))
  }

  // Fallback to Nominatim with Pune bounding box
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      query
    )}&countrycodes=in&viewbox=73.7,18.7,74.0,18.3&bounded=1&limit=5`
  )
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`)
  const data = await res.json()
  return (data || []).map((r: any) => ({
    id: String(r.place_id),
    label: String(r.display_name),
    lng: Number(r.lon),
    lat: Number(r.lat),
  }))
}

export async function reverseGeocode(lng: number, lat: number): Promise<string | null> {
  const token = getMapboxToken()
  if (token) {
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${token}&limit=1`
    const res = await fetch(url)
    if (!res.ok) return null
    const data = await res.json()
    const features = Array.isArray(data?.features) ? data.features : []
    return features[0]?.place_name ?? null
  }

  // Fallback to Nominatim
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
    )
    const data = await res.json()
    if (data && data.address) {
      const a = data.address
      const parts = [a.road, a.suburb, a.city || a.town || a.village].filter(Boolean)
      return parts.length ? parts.join(", ") : (data.display_name || null)
    }
  } catch {}
  return null
}