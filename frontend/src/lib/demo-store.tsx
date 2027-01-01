"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  INITIAL_AMBULANCES,
  INITIAL_AUDIT_LOGS,
  INITIAL_HANDOVERS,
  INITIAL_HOSPITALS,
  INITIAL_NOTIFICATIONS,
  INITIAL_REQUESTS,
  INITIAL_USERS,
  type DemoAmbulance,
  type DemoAuditLog,
  type DemoEmergencyRequest,
  type DemoHandoverRecord,
  type DemoHospital,
  type DemoJourneyStage,
  type DemoNotification,
  type DemoPriority,
  type DemoUserRecord,
  type MapPoint,
} from "@/lib/mock-data"
import { createTopicSocket, getTokenFromStorage, type WsConnectionState } from "@/lib/ws-client"

const STORAGE_KEY = "lifelink-demo-state-v2"

interface CreateRequestInput {
  address: string
  district: string
  landmark?: string
  point: MapPoint
  category: string
  priority: DemoPriority
  contactPhone: string
  patientCount: number
  patientName?: string
  patientAge?: string
  additionalNotes?: string
  isUnresponsive?: boolean
}

interface PersistedState {
  requests: DemoEmergencyRequest[]
  ambulances: DemoAmbulance[]
  hospitals: DemoHospital[]
  notifications: DemoNotification[]
  handovers: DemoHandoverRecord[]
  users: DemoUserRecord[]
  auditLogs: DemoAuditLog[]
  activePatientRequestId: string | null
  driverId: string
  driverAvailable: boolean
  trackingPaused: boolean
}

interface DemoContextValue extends PersistedState {
  wsState: WsConnectionState
  lastSyncedAt: string
  createRequest: (input: CreateRequestInput) => DemoEmergencyRequest
  cancelRequest: (requestId: string, reason?: string) => void
  assignAmbulance: (requestId: string, ambulanceId: string, hospitalId?: string) => void
  driverAcceptAssignment: (requestId: string) => void
  driverDeclineAssignment: (requestId: string) => void
  advanceRequestStage: (requestId: string, nextStage: DemoJourneyStage, actor?: "dispatcher" | "driver" | "hospital") => void
  acknowledgeIncomingPatient: (requestId: string) => void
  completeHandover: (requestId: string, receivingTeam?: string) => void
  toggleDriverAvailability: () => void
  updateHospitalCapacity: (
    hospitalId: string,
    patch: Partial<Pick<DemoHospital, "edAvailable" | "icuAvailable" | "occupiedBeds" | "diversionStatus">>
  ) => void
  toggleTrackingPaused: () => void
  markAllNotificationsRead: (role?: DemoNotification["role"]) => void
  toggleUserStatus: (userId: string) => void
  updateAmbulanceStatus: (ambulanceId: string, status: DemoAmbulance["status"]) => void
  resetDemo: () => void
  jumpToScenario: (preset: "patient_booking" | "dispatcher_review" | "driver_accepted" | "enroute_hospital") => void
}

const DemoContext = createContext<DemoContextValue | null>(null)

function nowHHMM(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
}

function nowHHMMSS(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`
}

function buildInitialState(): PersistedState {
  return {
    requests: [],
    ambulances: [],
    hospitals: [],
    notifications: [],
    handovers: [],
    users: [],
    auditLogs: [],
    activePatientRequestId: null,
    driverId: "",
    driverAvailable: false,
    trackingPaused: false,
  }
}

function lerpPoint(a: MapPoint, b: MapPoint, t: number): MapPoint {
  return {
    x: Math.round(a.x + (b.x - a.x) * t),
    y: Math.round(a.y + (b.y - a.y) * t),
  }
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(buildInitialState)
  const [hydrated, setHydrated] = useState(false)
  const [wsState, setWsState] = useState<WsConnectionState>("offline")
  const [lastSyncedAt, setLastSyncedAt] = useState("09:44")
  const simTickRef = useRef(0)

  // Hydrate persisted state on client mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedState>
        if (parsed && Array.isArray(parsed.requests) && parsed.requests.length > 0) {
          setState((prev) => ({ ...prev, ...parsed }))
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true)
    }
  }, [])

  // Persist updates to localStorage
  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated])

  // Attempt live backend WebSocket subscription (fails gracefully to synthetic demo updates)
  // Only open a protected connection when a JWT is present in storage; otherwise
  // stay offline and rely on synthetic demo updates. This avoids sending
  // unauthenticated requests on every page load.
  useEffect(() => {
    if (!hydrated || state.trackingPaused) {
      if (state.trackingPaused) setWsState("paused")
      return
    }
    const token = getTokenFromStorage()
    if (!token) {
      setWsState("offline")
      return
    }

    const socket = createTopicSocket({
      topic: "ambulances",
      token,
      maxRetries: 1,
      onStateChange: (next) => setWsState(next),
      onMessage: (payload) => {
        if (!payload?.id) return
        setLastSyncedAt(nowHHMM())
        setState((prev) => ({
          ...prev,
          ambulances: prev.ambulances.map((amb) =>
            amb.id === payload.id
              ? { ...amb, updatedAt: nowHHMM() }
              : amb
          ),
        }))
      },
    })

    return () => socket.close()
  }, [hydrated, state.trackingPaused])

  // Synthetic location movement along route when backend WS is offline and tracking is not paused
  useEffect(() => {
    if (!hydrated || state.trackingPaused) return

    const timer = setInterval(() => {
      simTickRef.current += 1
      const tick = simTickRef.current
      setState((prev) => {
        let moved = false
        const nextAmbulances = prev.ambulances.map((amb) => {
          const activeReq = prev.requests.find(
            (r) =>
              r.assignedAmbulanceId === amb.id &&
              (r.stage === "enroute_pickup" || r.stage === "enroute_hospital")
          )
          if (!activeReq) return amb
          const hosp = prev.hospitals.find((h) => h.id === activeReq.receivingHospitalId)
          if (activeReq.stage === "enroute_pickup") {
            const dx = activeReq.point.x - amb.point.x
            const dy = activeReq.point.y - amb.point.y
            const dist = Math.hypot(dx, dy)
            if (dist > 6) {
              moved = true
              const step = Math.min(0.14, 14 / dist)
              return { ...amb, point: lerpPoint(amb.point, activeReq.point, step), updatedAt: nowHHMM() }
            }
          } else if (activeReq.stage === "enroute_hospital" && hosp) {
            const dx = hosp.point.x - amb.point.x
            const dy = hosp.point.y - amb.point.y
            const dist = Math.hypot(dx, dy)
            if (dist > 6) {
              moved = true
              const step = Math.min(0.14, 14 / dist)
              return { ...amb, point: lerpPoint(amb.point, hosp.point, step), updatedAt: nowHHMM() }
            }
          }
          return amb
        })

        if (!moved && tick % 4 !== 0) return prev
        return {
          ...prev,
          ambulances: nextAmbulances,
          requests: prev.requests.map((r) => {
            if (r.stage === "enroute_pickup" && r.etaPickupMin && r.etaPickupMin > 1 && tick % 3 === 0) {
              return {
                ...r,
                etaPickupMin: Math.max(1, r.etaPickupMin - 1),
                distancePickupKm: Math.max(0.2, Number(((r.distancePickupKm ?? 1.5) - 0.3).toFixed(1))),
              }
            }
            if (r.stage === "enroute_hospital" && r.etaHospitalMin && r.etaHospitalMin > 1 && tick % 3 === 0) {
              return {
                ...r,
                etaHospitalMin: Math.max(1, r.etaHospitalMin - 1),
                distanceHospitalKm: Math.max(0.3, Number(((r.distanceHospitalKm ?? 2.0) - 0.4).toFixed(1))),
              }
            }
            return r
          }),
        }
      })
      setLastSyncedAt(nowHHMM())
    }, 3500)

    return () => clearInterval(timer)
  }, [hydrated, state.trackingPaused])

  const appendAudit = (
    logs: DemoAuditLog[],
    actor: string,
    role: string,
    action: string,
    target: string,
    outcome: DemoAuditLog["outcome"] = "Recorded"
  ): DemoAuditLog[] => [
    {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowHHMMSS(),
      actor,
      role,
      action,
      target,
      outcome,
    },
    ...logs,
  ]

  const createRequest = useCallback((input: CreateRequestInput): DemoEmergencyRequest => {
    const num = 2049 + Math.floor(Math.random() * 400)
    const id = `LL-${num}`
    const time = nowHHMM()
    const newReq: DemoEmergencyRequest = {
      id,
      patientName: input.patientName?.trim() || "Patient",
      contactPhone: input.contactPhone,
      category: input.category,
      priority: input.isUnresponsive ? "critical" : input.priority,
      patientCount: input.patientCount,
      patientAge: input.patientAge?.trim() || undefined,
      additionalNotes: input.additionalNotes?.trim() || undefined,
      address: input.address,
      district: input.district,
      landmark: input.landmark?.trim() || undefined,
      point: input.point,
      stage: "received",
      submittedAt: time,
      updatedAt: time,
      receivingHospitalId: "hosp-cedar",
      isUnresponsive: input.isUnresponsive,
      timeline: [
        {
          id: `t-${id}-1`,
          label: "Request received",
          time,
          detail: `Pickup captured at ${input.address}. Awaiting dispatcher review.`,
          actor: "patient",
        },
      ],
    }

    setState((prev) => ({
      ...prev,
      requests: [newReq, ...prev.requests],
      activePatientRequestId: id,
      notifications: [
        {
          id: `n-${Date.now()}-p`,
          requestId: id,
          role: "patient",
          title: "Request received",
          message: `${id} is awaiting dispatcher review. No ambulance has been assigned yet.`,
          time,
          tone: "info",
          read: false,
        },
        {
          id: `n-${Date.now()}-d`,
          requestId: id,
          role: "dispatcher",
          title: `${newReq.priority === "critical" ? "Critical" : "New"} request submitted`,
          message: `${id} (${newReq.category} · ${newReq.address}) awaiting review.`,
          time,
          tone: newReq.priority === "critical" ? "warning" : "info",
          read: false,
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(
        prev.auditLogs,
        newReq.patientName,
        "Patient",
        "Created emergency request",
        `${id} · ${newReq.address}`
      ),
    }))
    return newReq
  }, [])

  const cancelRequest = useCallback((requestId: string, reason = "Cancelled by patient") => {
    const time = nowHHMM()
    setState((prev) => {
      const target = prev.requests.find((r) => r.id === requestId)
      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                stage: "cancelled",
                updatedAt: time,
                cancellationReason: reason,
                timeline: [
                  ...r.timeline,
                  { id: `t-${Date.now()}`, label: "Request cancelled", time, detail: reason, actor: "patient" },
                ],
              }
            : r
        ),
        ambulances: target?.assignedAmbulanceId
          ? prev.ambulances.map((a) =>
              a.id === target.assignedAmbulanceId ? { ...a, status: "available", updatedAt: time } : a
            )
          : prev.ambulances,
        notifications: [
          {
            id: `n-${Date.now()}`,
            requestId,
            role: "all",
            title: `Request ${requestId} cancelled`,
            message: "Dispatcher has been notified. Assigned unit (if any) has been released.",
            time,
            tone: "warning",
            read: false,
          },
          ...prev.notifications,
        ],
        auditLogs: appendAudit(prev.auditLogs, "Patient", "Patient", "Cancelled request", requestId, "Warning"),
      }
    })
  }, [])

  const assignAmbulance = useCallback(
    (requestId: string, ambulanceId: string, hospitalId = "hosp-cedar") => {
      const time = nowHHMM()
      setState((prev) => {
        const amb = prev.ambulances.find((a) => a.id === ambulanceId)
        if (!amb) return prev
        const oldAmbId = prev.requests.find((r) => r.id === requestId)?.assignedAmbulanceId
        return {
          ...prev,
          requests: prev.requests.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  stage: "assigned",
                  assignedAmbulanceId: ambulanceId,
                  receivingHospitalId: hospitalId,
                  etaPickupMin: amb.etaToPickupMin ?? 6,
                  distancePickupKm: amb.distanceKm ?? 2.3,
                  etaHospitalMin: 8,
                  distanceHospitalKm: 3.1,
                  updatedAt: time,
                  timeline: [
                    ...r.timeline,
                    {
                      id: `t-${Date.now()}`,
                      label: "Ambulance assigned",
                      time,
                      detail: `Unit ${amb.callSign} (${amb.driverName}) assigned. Awaiting driver acknowledgement.`,
                      actor: "dispatcher",
                    },
                  ],
                }
              : r
          ),
          ambulances: prev.ambulances.map((a) => {
            if (a.id === ambulanceId) return { ...a, status: "assigned", updatedAt: time }
            if (oldAmbId && a.id === oldAmbId && oldAmbId !== ambulanceId) {
              return { ...a, status: "available", updatedAt: time }
            }
            return a
          }),
          driverId: ambulanceId,
          notifications: [
            {
              id: `n-${Date.now()}-pat`,
              requestId,
              role: "patient",
              title: "Ambulance assigned",
              message: `Unit ${amb.callSign} has been assigned to ${requestId}. Awaiting driver confirmation.`,
              time,
              tone: "info",
              read: false,
            },
            {
              id: `n-${Date.now()}-drv`,
              requestId,
              role: "driver",
              title: "New assignment",
              message: `${requestId} assigned to ${amb.callSign}. Review pickup details and respond.`,
              time,
              tone: "warning",
              read: false,
            },
            ...prev.notifications,
          ],
          auditLogs: appendAudit(
            prev.auditLogs,
            "Dispatcher",
            "Dispatcher",
            "Assigned ambulance",
            `${amb.callSign} → ${requestId}`
          ),
        }
      })
    },
    []
  )

  const driverAcceptAssignment = useCallback((requestId: string) => {
    const time = nowHHMM()
    setState((prev) => {
      const req = prev.requests.find((r) => r.id === requestId)
      const amb = prev.ambulances.find((a) => a.id === req?.assignedAmbulanceId)
      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                stage: "enroute_pickup",
                updatedAt: time,
                timeline: [
                  ...r.timeline,
                  {
                    id: `t-${Date.now()}-acc`,
                    label: "Driver accepted",
                    time,
                    detail: `${amb?.driverName ?? "Crew"} confirmed assignment.`,
                    actor: "driver",
                  },
                  {
                    id: `t-${Date.now()}-enr`,
                    label: "Ambulance en route",
                    time,
                    detail: `Unit ${amb?.callSign ?? ""} heading to ${r.address}.`,
                    actor: "driver",
                  },
                ],
              }
            : r
        ),
        ambulances: prev.ambulances.map((a) =>
          a.id === req?.assignedAmbulanceId ? { ...a, status: "enroute", updatedAt: time } : a
        ),
        notifications: [
          {
            id: `n-${Date.now()}`,
            requestId,
            role: "patient",
            title: `Ambulance ${amb?.callSign ?? ""} is en route`,
            message: `${amb?.driverName ?? "Your crew"} accepted ${requestId}. Live tracking is active.`,
            time,
            tone: "success",
            read: false,
          },
          ...prev.notifications,
        ],
        auditLogs: appendAudit(
          prev.auditLogs,
          amb?.driverName ?? "Driver",
          "Driver / EMT",
          "Accepted assignment & started en route",
          requestId
        ),
      }
    })
  }, [])

  const driverDeclineAssignment = useCallback((requestId: string) => {
    const time = nowHHMM()
    setState((prev) => {
      const req = prev.requests.find((r) => r.id === requestId)
      const amb = prev.ambulances.find((a) => a.id === req?.assignedAmbulanceId)
      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                stage: "reviewing",
                assignedAmbulanceId: undefined,
                updatedAt: time,
                timeline: [
                  ...r.timeline,
                  {
                    id: `t-${Date.now()}`,
                    label: "Unit unable to accept",
                    time,
                    detail: `${amb?.callSign ?? "Crew"} returned request to dispatcher review.`,
                    actor: "driver",
                  },
                ],
              }
            : r
        ),
        ambulances: prev.ambulances.map((a) =>
          a.id === req?.assignedAmbulanceId ? { ...a, status: "available", updatedAt: time } : a
        ),
        auditLogs: appendAudit(
          prev.auditLogs,
          amb?.driverName ?? "Driver",
          "Driver / EMT",
          "Declined assignment",
          requestId,
          "Warning"
        ),
      }
    })
  }, [])

  const advanceRequestStage = useCallback(
    (
      requestId: string,
      nextStage: DemoJourneyStage,
      actor: "dispatcher" | "driver" | "hospital" = "driver"
    ) => {
      const time = nowHHMM()
      const labelMap: Record<DemoJourneyStage, string> = {
        received: "Request received",
        reviewing: "Dispatcher reviewing",
        assigned: "Ambulance assigned",
        driver_accepted: "Driver accepted",
        enroute_pickup: "Ambulance en route",
        arrived_pickup: "Ambulance arrived at pickup",
        patient_onboard: "Patient onboard",
        enroute_hospital: "En route to hospital",
        arrived_hospital: "Arrived at hospital",
        handover_completed: "Handover completed",
        cancelled: "Request cancelled",
      }

      setState((prev) => {
        const req = prev.requests.find((r) => r.id === requestId)
        if (!req) return prev
        const hosp = prev.hospitals.find((h) => h.id === req.receivingHospitalId)
        const ambId = req.assignedAmbulanceId

        const nextAmbulances = prev.ambulances.map((a) => {
          if (a.id !== ambId) return a
          if (nextStage === "arrived_pickup") return { ...a, point: req.point, status: "enroute" as const, updatedAt: time }
          if (nextStage === "enroute_hospital") return { ...a, status: "transporting" as const, updatedAt: time }
          if (nextStage === "arrived_hospital" && hosp) return { ...a, point: hosp.point, status: "transporting" as const, updatedAt: time }
          if (nextStage === "handover_completed") return { ...a, status: "available" as const, updatedAt: time }
          return a
        })

        return {
          ...prev,
          ambulances: nextAmbulances,
          requests: prev.requests.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  stage: nextStage,
                  updatedAt: time,
                  timeline: [
                    ...r.timeline,
                    {
                      id: `t-${Date.now()}`,
                      label: labelMap[nextStage],
                      time,
                      detail:
                        nextStage === "enroute_hospital" && hosp
                          ? `Transporting to ${hosp.name}.`
                          : undefined,
                      actor,
                    },
                  ],
                }
              : r
          ),
          notifications:
            nextStage === "enroute_hospital"
              ? [
                  {
                    id: `n-${Date.now()}-h`,
                    requestId,
                    role: "hospital",
                    title: "Incoming patient en route",
                    message: `${requestId} (${req.category}) is en route to ${hosp?.shortName ?? "ED"}.`,
                    time,
                    tone: "warning",
                    read: false,
                  },
                  ...prev.notifications,
                ]
              : prev.notifications,
          auditLogs: appendAudit(
            prev.auditLogs,
            actor === "hospital" ? "Hospital Staff" : actor === "dispatcher" ? "Dispatcher" : "Driver",
            actor === "hospital" ? "Hospital Staff" : actor === "dispatcher" ? "Dispatcher" : "Driver / EMT",
            labelMap[nextStage],
            requestId
          ),
        }
      })
    },
    []
  )

  const acknowledgeIncomingPatient = useCallback((requestId: string) => {
    const time = nowHHMM()
    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) =>
        r.id === requestId
          ? {
              ...r,
              hospitalAcknowledged: true,
              updatedAt: time,
              timeline: [
                ...r.timeline,
                {
                  id: `t-${Date.now()}`,
                  label: "Hospital acknowledged",
                  time,
                  detail: "Receiving care team notified and preparing bay.",
                  actor: "hospital",
                },
              ],
            }
          : r
      ),
      notifications: [
        {
          id: `n-${Date.now()}`,
          requestId,
          role: "all",
          title: "Hospital acknowledged incoming patient",
          message: `Cedar Point Medical Center confirmed readiness for ${requestId}.`,
          time,
          tone: "success",
          read: false,
        },
        ...prev.notifications,
      ],
      auditLogs: appendAudit(prev.auditLogs, "Hospital Staff", "Hospital Staff", "Acknowledged patient", requestId),
    }))
  }, [])

  const completeHandover = useCallback((requestId: string, receivingTeam = "ED Bay 2 · Care Team A") => {
    const time = nowHHMM()
    setState((prev) => {
      const req = prev.requests.find((r) => r.id === requestId)
      if (!req) return prev
      const amb = prev.ambulances.find((a) => a.id === req.assignedAmbulanceId)
      const hosp = prev.hospitals.find((h) => h.id === req.receivingHospitalId)
      const newHandover: DemoHandoverRecord = {
        id: `HO-${903 + prev.handovers.length}`,
        requestId,
        hospitalId: hosp?.id ?? "hosp-cedar",
        hospitalName: hosp?.name ?? "Cedar Point Medical Center",
        ambulanceCallSign: amb?.callSign ?? "A-12",
        driverName: amb?.driverName ?? "Driver",
        category: req.category,
        priority: req.priority,
        arrivedAt: req.updatedAt,
        completedAt: time,
        receivingTeam,
      }

      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === requestId
            ? {
                ...r,
                stage: "handover_completed",
                hospitalAcknowledged: true,
                updatedAt: time,
                timeline: [
                  ...r.timeline,
                  {
                    id: `t-${Date.now()}`,
                    label: "Handover completed",
                    time,
                    detail: `${newHandover.hospitalName} · ${receivingTeam}`,
                    actor: "hospital",
                  },
                ],
              }
            : r
        ),
        ambulances: prev.ambulances.map((a) =>
          a.id === req.assignedAmbulanceId ? { ...a, status: "available", updatedAt: time } : a
        ),
        handovers: [newHandover, ...prev.handovers],
        notifications: [
          {
            id: `n-${Date.now()}`,
            requestId,
            role: "all",
            title: `Handover completed · ${requestId}`,
            message: `${newHandover.hospitalName} completed care handover. Request closed.`,
            time,
            tone: "success",
            read: false,
          },
          ...prev.notifications,
        ],
        auditLogs: appendAudit(prev.auditLogs, "Hospital Staff", "Hospital Staff", "Completed handover", requestId),
      }
    })
  }, [])

  const toggleDriverAvailability = useCallback(() => {
    setState((prev) => {
      const nextAvail = !prev.driverAvailable
      return {
        ...prev,
        driverAvailable: nextAvail,
        ambulances: prev.ambulances.map((a) =>
          a.id === prev.driverId
            ? { ...a, status: nextAvail ? "available" : "offline", updatedAt: nowHHMM() }
            : a
        ),
      }
    })
  }, [])

  const updateHospitalCapacity = useCallback(
    (
      hospitalId: string,
      patch: Partial<Pick<DemoHospital, "edAvailable" | "icuAvailable" | "occupiedBeds" | "diversionStatus">>
    ) => {
      const time = nowHHMM()
      setState((prev) => {
        const target = prev.hospitals.find((h) => h.id === hospitalId)
        return {
          ...prev,
          hospitals: prev.hospitals.map((h) =>
            h.id === hospitalId ? { ...h, ...patch, updatedAt: time } : h
          ),
          auditLogs: appendAudit(
            prev.auditLogs,
            "Hospital Staff",
            "Hospital Staff",
            "Updated hospital readiness",
            target?.shortName ?? hospitalId
          ),
        }
      })
    },
    []
  )

  const toggleTrackingPaused = useCallback(() => {
    setState((prev) => {
      const nextPaused = !prev.trackingPaused
      setWsState(nextPaused ? "paused" : "offline")
      return { ...prev, trackingPaused: nextPaused }
    })
  }, [])

  const markAllNotificationsRead = useCallback((role?: DemoNotification["role"]) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        !role || n.role === role || n.role === "all" ? { ...n, read: true } : n
      ),
    }))
  }, [])

  const toggleUserStatus = useCallback((userId: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, status: u.status === "Active" ? "Inactive" : "Active" } : u
      ),
    }))
  }, [])

  const updateAmbulanceStatus = useCallback((ambulanceId: string, status: DemoAmbulance["status"]) => {
    setState((prev) => ({
      ...prev,
      ambulances: prev.ambulances.map((a) =>
        a.id === ambulanceId ? { ...a, status, updatedAt: nowHHMM() } : a
      ),
    }))
  }, [])

  const resetDemo = useCallback(() => {
    const fresh = buildInitialState()
    setState(fresh)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh))
    } catch {
      // ignore
    }
  }, [])

  const jumpToScenario = useCallback(
    (preset: "patient_booking" | "dispatcher_review" | "driver_accepted" | "enroute_hospital") => {
      const fresh = buildInitialState()
      const time = nowHHMM()
      if (preset === "driver_accepted") {
        fresh.requests = fresh.requests.map((r) =>
          r.id === "LL-2048"
            ? {
                ...r,
                stage: "enroute_pickup",
                assignedAmbulanceId: "amb-a12",
                etaPickupMin: 6,
                distancePickupKm: 2.3,
                timeline: [
                  ...r.timeline,
                  { id: "t-acc-1", label: "Ambulance assigned", time, detail: "Unit A-12 assigned.", actor: "dispatcher" },
                  { id: "t-acc-2", label: "Driver accepted", time, detail: "Jordan Lee confirmed.", actor: "driver" },
                  { id: "t-acc-3", label: "Ambulance en route", time, actor: "driver" },
                ],
              }
            : r
        )
        fresh.ambulances = fresh.ambulances.map((a) =>
          a.id === "amb-a12" ? { ...a, status: "enroute", point: { x: 390, y: 315 } } : a
        )
      } else if (preset === "enroute_hospital") {
        fresh.requests = fresh.requests.map((r) =>
          r.id === "LL-2048"
            ? {
                ...r,
                stage: "enroute_hospital",
                assignedAmbulanceId: "amb-a12",
                etaHospitalMin: 8,
                distanceHospitalKm: 3.1,
                timeline: [
                  ...r.timeline,
                  { id: "t-h-1", label: "Ambulance assigned", time, actor: "dispatcher" },
                  { id: "t-h-2", label: "Driver accepted", time, actor: "driver" },
                  { id: "t-h-3", label: "Patient onboard", time, actor: "driver" },
                  { id: "t-h-4", label: "En route to hospital", time, detail: "Cedar Point Medical Center.", actor: "driver" },
                ],
              }
            : r
        )
        fresh.ambulances = fresh.ambulances.map((a) =>
          a.id === "amb-a12" ? { ...a, status: "transporting", point: { x: 605, y: 270 } } : a
        )
      }
      setState(fresh)
    },
    []
  )

  const value = useMemo<DemoContextValue>(
    () => ({
      ...state,
      wsState,
      lastSyncedAt,
      createRequest,
      cancelRequest,
      assignAmbulance,
      driverAcceptAssignment,
      driverDeclineAssignment,
      advanceRequestStage,
      acknowledgeIncomingPatient,
      completeHandover,
      toggleDriverAvailability,
      updateHospitalCapacity,
      toggleTrackingPaused,
      markAllNotificationsRead,
      toggleUserStatus,
      updateAmbulanceStatus,
      resetDemo,
      jumpToScenario,
    }),
    [
      state,
      wsState,
      lastSyncedAt,
      createRequest,
      cancelRequest,
      assignAmbulance,
      driverAcceptAssignment,
      driverDeclineAssignment,
      advanceRequestStage,
      acknowledgeIncomingPatient,
      completeHandover,
      toggleDriverAvailability,
      updateHospitalCapacity,
      toggleTrackingPaused,
      markAllNotificationsRead,
      toggleUserStatus,
      updateAmbulanceStatus,
      resetDemo,
      jumpToScenario,
    ]
  )

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}

export function useDemo() {
  const ctx = useContext(DemoContext)
  if (!ctx) throw new Error("useDemo must be used within DemoProvider")
  return ctx
}
