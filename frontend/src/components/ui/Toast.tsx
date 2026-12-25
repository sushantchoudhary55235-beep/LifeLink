"use client"

import { createContext, useCallback, useContext, useState, type ReactNode } from "react"
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react"

export type ToastTone = "success" | "info" | "warning" | "error"

interface ToastItem {
  id: number
  title: string
  description?: string
  tone: ToastTone
}

interface ToastContextValue {
  showToast: (title: string, tone?: ToastTone, description?: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showToast = useCallback(
    (title: string, tone: ToastTone = "info", description?: string) => {
      const id = Date.now() + Math.floor(Math.random() * 1000)
      setToasts((prev) => [...prev.slice(-2), { id, title, description, tone }])
      setTimeout(() => dismiss(id), 4000)
    },
    [dismiss]
  )

  const toneStyles: Record<ToastTone, { bg: string; icon: ReactNode }> = {
    success: {
      bg: "bg-white border-teal-200 text-navy",
      icon: <CheckCircle2 className="h-5 w-5 text-teal shrink-0" aria-hidden="true" />,
    },
    info: {
      bg: "bg-white border-blue-200 text-navy",
      icon: <Info className="h-5 w-5 text-info shrink-0" aria-hidden="true" />,
    },
    warning: {
      bg: "bg-white border-warning-200 text-navy",
      icon: <AlertTriangle className="h-5 w-5 text-warning shrink-0" aria-hidden="true" />,
    },
    error: {
      bg: "bg-white border-emergency-200 text-navy",
      icon: <XCircle className="h-5 w-5 text-emergency shrink-0" aria-hidden="true" />,
    },
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        role="region"
        aria-live="polite"
        aria-label="Notifications"
        className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto z-[70] flex flex-col gap-2 pointer-events-none sm:w-80"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-card border p-3.5 shadow-elevated ${toneStyles[toast.tone].bg}`}
          >
            {toneStyles[toast.tone].icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-navy">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-ink-secondary mt-0.5">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 text-ink-muted hover:text-navy rounded"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error("useToast must be used within ToastProvider")
  return ctx
}
