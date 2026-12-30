"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Activity, Ambulance, Building2, LayoutDashboard, ListChecks, MapPin, Radio, RefreshCw } from "lucide-react"
import { AppShell } from "@/components/ui/AppShell"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { Button } from "@/components/ui/Button"
import { apiFetch, ROUTES } from "@/lib/api"
import { getAccessToken } from "@/lib/auth"
import { fetchCurrentUser, type UserProfile } from "@/lib/user-api"
import { fetchEmergencyRequests, type BackendRequest } from "@/lib/dispatcher-api"
import { fetchActiveDispatches, type TrackingDispatch } from "@/lib/tracking-api"
import type { AvailableAmbulance } from "@/lib/types"
import { createTopicSocket } from "@/lib/ws-client"
import { LiveDispatchWorkflow } from "./LiveDispatchWorkflow"
import { LiveDispatcherTracking } from "./LiveDispatcherTracking"

export interface Hospital {
  id: string
  name: string
  diversion_status: string
  ed_beds: number
  icu_beds: number
  occupied_beds: number
}

const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "queue", label: "Queue", icon: ListChecks },
  { id: "active", label: "Dispatches", icon: Radio },
  { id: "map", label: "GPS map", icon: MapPin },
  { id: "fleet", label: "Available fleet", icon: Ambulance },
  { id: "hospitals", label: "Hospital readiness", icon: Building2 },
  { id: "activity", label: "Activity", icon: Activity },
]

// The shared collection clients return the first 50 records. Continue through
// the same routes so older pending emergencies are not hidden by history.
async function pages<T extends { id: string }>(first: () => Promise<T[]>, route: string) {
  const rows = new Map<string, T>()
  let page = await first()
  let offset = 0
  while (true) {
    const previous = rows.size
    for (const row of page) rows.set(row.id, row)
    if (page.length < 50) return Array.from(rows.values())
    if (rows.size === previous) throw new Error("Repeated page. Refresh to retry.")
    offset += page.length
    page = await apiFetch<T[]>(route + "?offset=" + offset)
  }
}

const requests = () => pages<BackendRequest>(fetchEmergencyRequests, ROUTES.EMERGENCY_REQUESTS)
const assignments = () => pages<TrackingDispatch>(fetchActiveDispatches, ROUTES.DISPATCH_REQUESTS)
const hospitals = () => pages(() => apiFetch<Hospital[]>(ROUTES.HOSPITALS), ROUTES.HOSPITALS)
const fleet = () => apiFetch<AvailableAmbulance[]>(ROUTES.DISPATCH_AVAILABLE_AMBULANCES + "?limit=200")

function useRecords<T>(read: () => Promise<T[]>, revision: number) {
  const [result, setResult] = useState<{ rows: T[]; time?: number; error?: string }>({ rows: [] })
  useEffect(() => {
    let current = true
    const timeout = window.setTimeout(() => {
      if (current) setResult(old => ({ ...old, error: "Refresh timed out. Retrying automatically." }))
    }, 12000)
    read().then(rows => {
      if (current) setResult({ rows, time: Date.now() })
    }).catch(error => {
      if (current) setResult(old => ({ ...old, error: error instanceof Error ? error.message : "Request failed" }))
    }).finally(() => window.clearTimeout(timeout))
    return () => {
      current = false
      window.clearTimeout(timeout)
    }
  }, [read, revision])
  return result
}

export function DispatcherConsole() {
  const [profile, setProfile] = useState<UserProfile>()
  const [error, setError] = useState("")
  useEffect(() => {
    let current = true
    const token = getAccessToken()
    function checkSession() {
      if (getAccessToken() !== token) {
        current = false
        setProfile(undefined)
        setError("Session changed. Reload to continue.")
      }
    }
    if (!token) setError("Sign in with a dispatcher or administrator account.")
    else fetchCurrentUser().then(user => {
      if (!current) return
      if (user.is_active && ["dispatcher", "admin"].includes(user.role.toLowerCase())) setProfile(user)
      else setError("This account does not have dispatch access.")
    }).catch(() => { if (current) setError("Unable to verify your session. Check your connection or sign in again.") })
    window.addEventListener("storage", checkSession)
    return () => { current = false; window.removeEventListener("storage", checkSession) }
  }, [])
  if (!profile) return (
    <main className="max-w-lg mx-auto p-6 mt-12 space-y-4">
      <h1 className="text-2xl font-bold">LifeLink dispatch</h1>
      <p role="status">{error || "Verifying dispatch access…"}</p>
      {error && <Link href="/login" className="font-semibold underline">Sign in</Link>}
    </main>
  )
  return <Workspace profile={profile} />
}

function Workspace({ profile }: { profile: UserProfile }) {
  const [view, setView] = useState("overview")
  const [revision, setRevision] = useState(0)
  const [priority, setPriority] = useState("all")
  const [selected, setSelected] = useState("")
  const [notice, setNotice] = useState("")
  const [confirmedId, setConfirmedId] = useState("")
  const [locked, setLocked] = useState<BackendRequest>()
  const busy = !!locked
  const [failure, setFailure] = useState("")
  const refresh = useCallback(() => setRevision(n => n + 1), [])
  const queue = useRecords(requests, revision)
  const dispatch = useRecords(assignments, revision)
  const units = useRecords(fleet, revision)
  const facilities = useRecords(hospitals, revision)

  useEffect(() => {
    let scheduled: number | undefined
    const socket = createTopicSocket({
      topic: "requests",
      onMessage: () => {
        if (!scheduled) scheduled = window.setTimeout(() => { scheduled = undefined; refresh() }, 400)
      },
    })
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener("focus", refresh)
    return () => {
      window.clearTimeout(scheduled)
      window.clearInterval(timer)
      socket.close()
      window.removeEventListener("focus", refresh)
    }
  }, [refresh])

  const active = dispatch.rows.filter(d =>
    !["completed", "cancelled"].includes(d.status.toLowerCase()) &&
    !["closed", "cancelled"].includes(d.request_status.toLowerCase()))
  useEffect(() => {
    if (confirmedId && !queue.error && !queue.rows.some(r => r.id === confirmedId && r.status === "pending")) {
      setConfirmedId("")
    }
  }, [confirmedId, queue.rows, queue.error])
  const pending = queue.rows.filter(r => r.id !== confirmedId && r.status === "pending" && !active.some(d => d.request_id === r.id))
  const visible = pending.filter(r => priority === "all" || r.priority === priority)
  const current = locked ?? visible.find(r => r.id === selected) ?? (!selected ? visible[0] : undefined)
  const errors = [
    ["Emergency queue", queue.error], ["Dispatches", dispatch.error],
    ["Fleet", units.error], ["Hospitals", facilities.error],
  ].filter(([, message]) => message)
  const counts = [
    { name: "Pending", value: pending.length, tab: "queue", source: queue },
    { name: "Critical", value: pending.filter(r => r.priority === "critical").length, tab: "queue", source: queue },
    { name: "Available units", value: units.rows.length === 200 ? "200+" : units.rows.length, tab: "fleet", source: units },
    { name: "Active dispatches", value: active.length, tab: "active", source: dispatch },
  ]
  const navigate = (id: string) => {
    if (busy) return
    setView(id)
    window.scrollTo(0, 0)
  }
  const card = "min-w-0 rounded-card bg-white border border-border shadow-card p-4 space-y-3 break-words"
  return (
    <AppShell
      portalLabel="Dispatch" portalSubtitle="Emergency operations"
      userLabel={[profile.first_name, profile.last_name].filter(Boolean).join(" ") || profile.email}
      userRole={profile.role} activeId={view} onSelectNav={navigate}
      navItems={tabs.map(tab => ({ ...tab, badge: tab.id === "queue" ? pending.length : tab.id === "active" ? active.length : undefined }))}
      headerExtra={<Button size="sm" variant="secondary" onClick={refresh} aria-label="Refresh dispatch records"
        className="dispatch-refresh"><RefreshCw size={16} /></Button>}
    >
      {/* Scope demo-only shell controls to this route until AppShell exposes a live mode. */}
      <style>{`
        .dispatch-refresh + span,
        .dispatch-refresh ~ button[aria-label="Reset demo scenario"],
        [aria-label="Dispatch navigation"] > nav + div > .rounded-control:first-child {
          display: none;
        }
      `}</style>
      <div className="mx-auto max-w-[1500px] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{tabs.find(t => t.id === view)?.label}</h1>
          <span className="text-xs text-ink-secondary">Queue updated {queue.time ? new Date(queue.time).toLocaleTimeString() : "—"} · Refreshes every 15s</span>
        </div>
        {errors.map(([name, message]) => <AlertBanner key={name} tone="warning" title={name + " unavailable · saved results may be stale"} description={message} />)}
        {failure && <AlertBanner tone="error" title="Assignment needs review" description={failure}
          action={<Button size="sm" variant="ghost" onClick={() => setFailure("")}>Dismiss</Button>} />}
        {notice && <AlertBanner tone="success" title="Dispatch confirmed" description={notice}
          action={<Button size="sm" variant="ghost" onClick={() => setNotice("")}>Dismiss</Button>} />}
        {view === "overview" && <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          {counts.map(c => <button key={c.name} className={card + " text-left hover:border-teal"} onClick={() => {
            if (busy) return
            setPriority(c.name === "Critical" ? "critical" : "all")
            setSelected("")
            navigate(c.tab)
          }}>
            <span className="block text-xs font-semibold text-ink-secondary">{c.name}</span>
            <strong className={c.name === "Critical" ? "text-action text-3xl" : "text-3xl"}>{c.source.time && !c.source.error ? c.value : "—"}</strong>
          </button>)}
        </div>}
        {(view === "overview" || view === "queue") && (
          <div className="grid gap-4 md:grid-cols-[minmax(240px,1fr)_minmax(0,2fr)] items-start">
            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">Incoming emergencies</h2>
                <select aria-label="Filter priority" disabled={busy} className="p-2 text-sm border rounded-control capitalize"
                  value={priority} onChange={e => { setPriority(e.target.value); setSelected("") }}>
                  {["all","critical","urgent","standard","low"].map(p => <option key={p} value={p}>{p === "all" ? "All priorities" : p}</option>)}
                </select>
              </div>
              <div className="max-h-[42vh] md:max-h-[65vh] overflow-y-auto space-y-2">
                {visible.map(r => <button key={r.id} disabled={busy} onClick={() => setSelected(r.id)}
                  aria-pressed={r.id === current?.id}
                  className={"block w-full rounded-control text-left p-3 border text-sm space-y-1 " + (r.id === current?.id ? "bg-teal-50 border-teal" : "border-border hover:bg-surface-app")}>
                  <span className="flex justify-between gap-2 text-xs"><b className={r.priority === "critical" ? "text-action uppercase" : "uppercase"}>{r.priority}</b>{new Date(r.created_at).toLocaleString()}</span>
                  <strong className="block">{r.chief_complaint || "Emergency"}</strong>
                  <span className="block text-ink-secondary">{r.address_text || "Address unavailable"}</span>
                  <span className="block font-mono text-xs">{r.id.slice(0,8)}</span>
                </button>)}
                {!visible.length && <p className="text-sm">{queue.error ? "Queue unavailable" : queue.time ? "No pending requests for this filter." : "Loading requests…"}</p>}
              </div>
            </section>
            {current ? <LiveDispatchWorkflow key={current.id} request={current} hospitals={facilities.rows}
              blocked={!!queue.error || !!dispatch.error || !!facilities.error || !dispatch.time || !facilities.time}
              onBusy={value => {
                if (value) { setNotice(""); setFailure("") }
                setLocked(value ? current : undefined)
              }} onFailure={setFailure} refresh={refresh} onConfirmed={message => {
                setConfirmedId(current.id)
                setNotice(message)
                setSelected("")
                setView("active")
                window.scrollTo(0, 0)
              }} /> : <p className={card}>Select a pending request to review its pickup and eligible ambulances.</p>}
          </div>
        )}
        {(view === "active" || view === "map" || view === "overview") &&
          <LiveDispatcherTracking dispatches={active} hospitals={facilities.rows} map={view === "map"} loaded={!!dispatch.time} refresh={refresh} />}
        {view === "fleet" && <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {units.rows.map(a => <article key={a.id} className={card}>
            <h2 className="font-bold">{a.call_sign} · {a.plate}</h2>
            <p className="text-sm">{a.base_station || "Base unavailable"} · Crew capacity {a.max_crew ?? "—"}</p>
            <p className="text-sm text-ink-secondary">{a.capabilities?.join(" · ") || "Capabilities unavailable"}</p>
          </article>)}
          {!units.rows.length && <p>{units.error ? "Fleet unavailable" : units.time ? "No units available." : "Loading fleet…"}</p>}
        </div>}
        {view === "hospitals" && <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {facilities.rows.map(h => <article key={h.id} className={card}>
            <h2 className="font-bold">{h.name}</h2>
            <p className="capitalize text-sm">Diversion · {h.diversion_status || "Unknown"}</p>
            <p className="text-sm">ED beds {h.ed_beds ?? "—"} · ICU beds {h.icu_beds ?? "—"} · Occupied {h.occupied_beds ?? "—"}</p>
          </article>)}
          {!facilities.rows.length && <p>{facilities.error ? "Hospitals unavailable" : facilities.time ? "No hospitals returned." : "Loading hospitals…"}</p>}
        </div>}
        {view === "activity" && <section className={card}>
          <h2 className="font-bold">Latest update per emergency</h2>
          {queue.rows.slice().sort((a,b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at)).map(r =>
            <div key={r.id} className="border-t pt-3 text-sm flex flex-wrap justify-between gap-2">
              <span>{r.id.slice(0,8)} · {r.chief_complaint || "Emergency"} · <b>{r.status.replaceAll("_"," ")}</b></span>
              <time>{new Date(r.updated_at || r.created_at).toLocaleString()}</time>
            </div>)}
          {!queue.rows.length && <p>No activity available.</p>}
        </section>}
      </div>
    </AppShell>
  )
}
