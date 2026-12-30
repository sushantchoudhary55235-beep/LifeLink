"use client"

import { useEffect, useRef, useState } from "react"
import { Radio } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { createTopicSocket, type WsConnectionState } from "@/lib/ws-client"
import { fetchTrackingLocation, type TrackingDispatch, type TrackingLocation, type WsLocationUpdate } from "@/lib/tracking-api"

type Fix = TrackingLocation & {
  eta_min?: number
  remaining_distance_km?: number
  source: "Socket" | "Polling"
}
type Props = {
  dispatches: (TrackingDispatch & { hospital_id?: string | null })[]
  hospitals: { id: string; name: string }[]
  map: boolean
  loaded: boolean
  refresh: () => void
}
type Point = { lat: number; lng: number }
const staleMs = 30000

function point(lat?: number | null, lng?: number | null): Point | null {
  return lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

function time(fix?: Fix) {
  return Date.parse(fix?.location_updated_at || "") || 0
}

// Local tangent-plane projection. No invented street network, route or interpolated movement.
function PositionPlot({ vehicle, pickup }: { vehicle: Point | null; pickup: Point | null }) {
  const center = vehicle ?? pickup
  if (!center) return <p>Waiting for coordinates.</p>
  const dx = pickup ? (pickup.lng - center.lng) * Math.cos(center.lat * Math.PI / 180) : 0
  const dy = pickup ? center.lat - pickup.lat : 0
  const scale = Math.max(Math.abs(dx) / 244, Math.abs(dy) / 112, 0.00001)
  const x = dx / scale / 2
  const y = dy / scale / 2
  return <figure className="rounded-control bg-surface-app p-3">
    <svg viewBox="0 0 320 180" role="img" aria-label="Relative GPS positions, north up" className="w-full max-h-64">
      {Array.from({ length: 15 }, (_, i) => <path key={i} d={"M" + (i*24) + " 0v180M0 " + (i*24) + "h320"} stroke="#dbe4eb" />)}
      <text x="8" y="16" fontSize="12" fill="#475569">N ↑</text>
      {pickup && <circle cx={160+x} cy={90+y} r="11" fill="white" stroke="#D93645" strokeWidth="4" />}
      {vehicle && <circle cx={160-x} cy={90-y} r="7" fill="#16866B" stroke="white" strokeWidth="2" />}
    </svg>
    <figcaption className="text-xs flex flex-wrap gap-3">
      {vehicle && <b className="text-teal-700">● Ambulance</b>}
      {pickup && <b className="text-action">○ Pickup</b>}
      <span>Relative positions · Auto-scaled</span>
    </figcaption>
  </figure>
}

export function LiveDispatcherTracking({ dispatches, hospitals, map, loaded, refresh }: Props) {
  const [connection, setConnection] = useState<WsConnectionState>("connecting")
  const [fixes, setFixes] = useState<Record<string, Fix>>({})
  const [failures, setFailures] = useState<string[]>([])
  const [now, setNow] = useState(Date.now)
  const latest = useRef<Record<string, Fix>>({})
  const [chosen, setChosen] = useState("")
  const selected = dispatches.find(d => d.id === chosen) ?? dispatches[0]
  // Only restart subscriptions when actual assignments change, not on every queue refresh.
  const roster = JSON.stringify(dispatches.map(d => [d.ambulance_id, d.request_id, d.id]).sort())

  useEffect(() => {
    const records: [string,string,string][] = JSON.parse(roster)
    const units = new Map(records.map(([unit, request, id]) => [unit, { request, id }]))
    let alive = true
    let polling = false
    latest.current = Object.fromEntries(records.flatMap(([, , id]) => latest.current[id] ? [[id, latest.current[id]]] : []))
    setFixes(latest.current)
    setFailures([])
    if (!records.length) return
    setNow(Date.now())

    function save(id: string, fix: Fix) {
      if (!alive || !point(fix.location_lat, fix.location_lng)) return
      const old = latest.current[id]
      if (old && (time(old) > time(fix) || (time(old) === time(fix) && old.source === "Socket" && fix.source === "Polling" && fix.is_simulating))) return
      latest.current = { ...latest.current, [id]: fix }
      setFixes(latest.current)
    }

    const socket = createTopicSocket<WsLocationUpdate>({
      topic: "ambulances",
      onStateChange: state => { if (alive) setConnection(state) },
      onMessage: update => {
        const entry = units.get(update?.ambulance_id)
        if (!entry || update.type !== "location_update" || entry.request !== update.request_id) return
        save(entry.id, {
          ...update, location_updated_at: update.timestamp, is_simulating: update.simulated,
          source: "Socket",
        })
      },
    })

    async function poll() {
      if (polling || !alive) return
      polling = true
      const failed: string[] = []
      const missing = records.filter(([, , id]) => {
        const fix = latest.current[id]
        return fix?.source !== "Socket" || Date.now() - time(fix) > 10000
      })
      for (let i = 0; alive && i < missing.length; i += 5) {
        await Promise.all(missing.slice(i,i+5).map(async ([unit, , id]) => {
          try {
            const fix = await fetchTrackingLocation(unit)
            if (fix.ambulance_id !== unit || !point(fix.location_lat, fix.location_lng)) failed.push(id)
            else save(id, { ...fix, source: "Polling" })
          } catch {
            failed.push(id)
          }
        }))
      }
      if (alive) setFailures(failed)
      polling = false
    }
    void poll()
    const timer = window.setInterval(() => { setNow(Date.now()); void poll() }, 5000)
    return () => { alive = false; window.clearInterval(timer); socket.close() }
  }, [roster])

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-bold">Active dispatches · Simulated GPS</h2>
        <div className="flex items-center flex-wrap gap-2 text-xs text-ink-secondary">
          {!!dispatches.length && <><Radio size={15} /> Socket {connection}</>}
          <Button variant="secondary" size="sm" onClick={refresh}>Refresh assignments</Button>
        </div>
      </div>
      {!dispatches.length && <p className="bg-white border border-border p-5 rounded-card text-sm">{loaded ? "No active dispatches." : "Waiting for dispatch records…"}</p>}
      {map && selected && <select className="w-full p-3 border rounded-control bg-white text-sm" aria-label="Monitor ambulance" value={selected.id} onChange={e => setChosen(e.target.value)}>
        {dispatches.map(d => <option key={d.id} value={d.id}>{d.ambulance_call_sign || d.ambulance_id} · {d.request_id.slice(0,8)}</option>)}
      </select>}
      <div className={map ? "" : "grid gap-3 xl:grid-cols-2"}>
        {(map && selected ? [selected] : dispatches).map(d => {
          const fix = fixes[d.id]
          const vehicle = point(fix?.location_lat, fix?.location_lng)
          const pickup = point(d.request_location_lat, d.request_location_lng)
          const stale = !time(fix) || now - time(fix) > staleMs
          const failed = failures.includes(d.id) && (fix?.source !== "Socket" || stale)
          return <article key={d.id} className="bg-white border border-border shadow-card rounded-card p-4 space-y-3 text-sm min-w-0 break-words">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="font-bold text-base">{d.ambulance_call_sign || d.ambulance_id}</h3>
              <span className="bg-teal-50 text-teal-700 font-semibold rounded-full px-3 py-1 capitalize">{d.request_status.replaceAll("_"," ")}</span>
            </div>
            <p className="text-xs text-ink-secondary break-all">Request {d.request_id}</p>
            <p><b className="capitalize">{d.priority}</b> · {d.chief_complaint || "Emergency"}</p>
            <p>Pickup · {d.address_text || "Address unavailable"}</p>
            <p>Destination · {d.hospital_id ? hospitals.find(h => h.id === d.hospital_id)?.name || d.hospital_id : "Not selected"}</p>
            <p className="text-xs text-ink-secondary">Unit status · {d.ambulance_status?.replaceAll("_", " ") || "Unknown"}
              {d.assigned_at && " · Assigned " + new Date(d.assigned_at).toLocaleString()}</p>
            {map && <PositionPlot vehicle={vehicle} pickup={pickup} />}
            <div className="border-t pt-3 space-y-1">
              <p className="font-semibold">{vehicle ? vehicle.lat.toFixed(6) + ", " + vehicle.lng.toFixed(6) : "Location unavailable"}</p>
              {fix && <p className="text-xs text-ink-secondary">{fix.source} · {fix.is_simulating ? "Simulation running" : "Simulation inactive"} · {time(fix) ? new Date(time(fix)).toLocaleString() : "Update time unknown"}</p>}
              {failed && <p className="text-action">GPS refresh unavailable. Retrying…</p>}
              {fix && stale && <p className="text-warning-700">Stale or unverified location · Last known position only</p>}
              {fix && !failed && !stale && d.request_status === "enroute_scene" &&
                <p>Pickup ETA {fix.eta_min == null ? "unavailable" : fix.eta_min + " min"} · {fix.remaining_distance_km == null ? "Distance unavailable" : fix.remaining_distance_km + " km remaining"}</p>}
            </div>
          </article>
        })}
      </div>
    </section>
  )
}
