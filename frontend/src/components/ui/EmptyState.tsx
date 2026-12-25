import type { ReactNode } from "react"
import { AlertCircle, Inbox, Loader2 } from "lucide-react"
import { Button } from "./Button"

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4 rounded-card border border-dashed border-border-strong bg-white">
      <div className="h-11 w-11 rounded-full bg-surface-muted text-ink-muted flex items-center justify-center mb-3">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="text-sm font-semibold text-navy">{title}</h3>
      <p className="text-xs text-ink-secondary mt-1 max-w-xs leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function LoadingState({ label = "Loading requests…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center py-10 px-4 rounded-card border border-border bg-white text-ink-secondary"
    >
      <Loader2 className="h-6 w-6 animate-spin text-navy mb-2.5" aria-hidden="true" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  )
}

export function ErrorState({
  title = "Could not load requests",
  description = "Check your connection, then try again.",
  onRetry,
}: {
  title?: string
  description?: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center py-10 px-4 rounded-card border border-emergency-200 bg-emergency-50/40"
    >
      <div className="h-11 w-11 rounded-full bg-emergency-100 text-action flex items-center justify-center mb-3">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-navy">{title}</h3>
      <p className="text-xs text-ink-secondary mt-1 max-w-xs">{description}</p>
      {onRetry && (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  )
}
