import type { ReactNode } from "react"
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react"

export type AlertTone = "success" | "warning" | "error" | "info"

interface AlertBannerProps {
  tone: AlertTone
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

const alertStyles: Record<AlertTone, { wrap: string; title: string; desc: string; icon: typeof Info; iconCls: string }> = {
  success: {
    wrap: "bg-teal-50 border-teal-200",
    title: "text-teal-800",
    desc: "text-teal-700",
    icon: CheckCircle2,
    iconCls: "text-teal",
  },
  warning: {
    wrap: "bg-warning-50 border-warning-200",
    title: "text-warning-800",
    desc: "text-warning-700",
    icon: AlertTriangle,
    iconCls: "text-warning",
  },
  error: {
    wrap: "bg-emergency-50 border-emergency-200",
    title: "text-emergency-800",
    desc: "text-emergency-700",
    icon: XCircle,
    iconCls: "text-action",
  },
  info: {
    wrap: "bg-info-50 border-info-200",
    title: "text-info-800",
    desc: "text-info-700",
    icon: Info,
    iconCls: "text-info",
  },
}

export function AlertBanner({
  tone,
  title,
  description,
  action,
  className = "",
}: AlertBannerProps) {
  const s = alertStyles[tone]
  const Icon = s.icon
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`flex flex-col sm:flex-row sm:items-center gap-3 rounded-card border p-3.5 ${s.wrap} ${className}`}
    >
      <div className="flex items-start gap-2.5 flex-1 min-w-0">
        <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${s.iconCls}`} aria-hidden="true" />
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${s.title}`}>{title}</p>
          {description && <p className={`text-xs mt-0.5 leading-relaxed ${s.desc}`}>{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
