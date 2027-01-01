import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Navigation,
  ShieldCheck,
  WifiOff,
  XCircle,
} from "lucide-react"
import type { DemoPriority } from "@/lib/mock-data"

export function PriorityBadge({ priority }: { priority: DemoPriority | string }) {
  const norm = priority.toLowerCase()
  if (norm === "critical") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emergency-50 border border-emergency-200 px-2.5 py-0.5 text-xs font-semibold text-action whitespace-nowrap">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Critical
      </span>
    )
  }
  if (norm === "high" || norm === "urgent") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warning-50 border border-warning-200 px-2.5 py-0.5 text-xs font-semibold text-warning-800 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        High
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-info-50 border border-info-200 px-2.5 py-0.5 text-xs font-semibold text-info-700 whitespace-nowrap">
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Standard
    </span>
  )
}

export type StatusBadgeTone =
  | "pending"
  | "assigned"
  | "enroute"
  | "available"
  | "completed"
  | "cancelled"
  | "offline"
  | "limited"
  | "info"

const statusStyles: Record<StatusBadgeTone, { cls: string; icon: typeof Clock }> = {
  pending: {
    cls: "bg-warning-50 border-warning-200 text-warning-800",
    icon: Clock,
  },
  assigned: {
    cls: "bg-info-50 border-info-200 text-info-700",
    icon: ShieldCheck,
  },
  enroute: {
    cls: "bg-info-50 border-info-200 text-info-800",
    icon: Navigation,
  },
  available: {
    cls: "bg-teal-50 border-teal-200 text-teal-700",
    icon: CheckCircle2,
  },
  completed: {
    cls: "bg-teal-50 border-teal-200 text-teal-700",
    icon: CheckCircle2,
  },
  cancelled: {
    cls: "bg-emergency-50 border-emergency-200 text-action",
    icon: XCircle,
  },
  offline: {
    cls: "bg-slate-100 border-slate-300 text-slate-700",
    icon: WifiOff,
  },
  limited: {
    cls: "bg-warning-50 border-warning-200 text-warning-800",
    icon: AlertTriangle,
  },
  info: {
    cls: "bg-slate-100 border-slate-200 text-navy",
    icon: Info,
  },
}

export function StatusBadge({
  tone,
  label,
}: {
  tone: StatusBadgeTone
  label: string
}) {
  const { cls, icon: Icon } = statusStyles[tone]
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
}

export function stageToBadge(stage: string): { tone: StatusBadgeTone; label: string } {
  switch (stage) {
    case "received":
      return { tone: "pending", label: "Received" }
    case "reviewing":
      return { tone: "pending", label: "Dispatcher is reviewing your request" }
    case "assigned":
      return { tone: "assigned", label: "Ambulance assigned" }
    case "driver_accepted":
      return { tone: "assigned", label: "Driver accepted" }
    case "enroute_pickup":
      return { tone: "enroute", label: "Ambulance on the way" }
    case "arrived_pickup":
      return { tone: "available", label: "Ambulance arrived" }
    case "patient_onboard":
      return { tone: "enroute", label: "Patient onboard" }
    case "enroute_hospital":
      return { tone: "enroute", label: "Transporting to hospital" }
    case "arrived_hospital":
      return { tone: "assigned", label: "Arrived at hospital" }
    case "handover_completed":
      return { tone: "completed", label: "Patient handed over" }
    case "cancelled":
      return { tone: "cancelled", label: "Cancelled" }
    default:
      return { tone: "info", label: stage }
  }
}
