"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight, LogOut, RefreshCw, ShieldCheck } from "lucide-react"
import { BookingFlow } from "@/components/patient/BookingFlow"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { Button } from "@/components/ui/Button"
import { Logo } from "@/components/ui/Logo"
import {
  clearGuestTokens,
  getGuestAccessToken,
  getGuestRefreshToken,
  isTokenExpired,
} from "@/lib/auth"
import { refreshGuestSession, revokeGuestSession, fetchGuestRequest } from "@/lib/guest-api"

export default function GuestBookingPage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const [requestId, setRequestId] = useState<string | null>(null)
  const [tracked, setTracked] = useState<Record<string, unknown> | null>(null)
  const [trackingError, setTrackingError] = useState("")

  useEffect(() => {
    let cancelled = false
    async function restore() {
      const token = getGuestAccessToken()
      if (!token) {
        router.replace("/guest")
        return
      }
      if (isTokenExpired(token)) {
        const ok = await refreshGuestSession()
        if (!ok) {
          clearGuestTokens()
          router.replace("/guest")
          return
        }
      }
      if (!cancelled) setReady(true)
    }
    restore()
    return () => {
      cancelled = true
    }
  }, [router])

  const handleLogout = async () => {
    await revokeGuestSession()
    router.replace("/guest")
  }

  const handleTrack = async () => {
    if (!requestId) return
    setTrackingError("")
    try {
      const data = await fetchGuestRequest(requestId)
      setTracked(data as unknown as Record<string, unknown>)
    } catch (err) {
      setTrackingError(err instanceof Error ? err.message : "Could not load request.")
    }
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-surface-app flex items-center justify-center">
        <p className="text-sm text-ink-secondary">Loading guest session…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-surface-app flex flex-col">
      <header className="h-16 bg-white border-b border-border px-4 sm:px-6 flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 rounded-full px-2.5 py-1">
            Guest session
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="text-sm font-semibold text-navy hover:text-action inline-flex items-center gap-1.5"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            End session
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 py-8">
        <div className="max-w-3xl mx-auto space-y-5">
          {error && <AlertBanner tone="error" title="Error" description={error} />}

          {!requestId ? (
            <BookingFlow
              guestMode
              onCancel={() => router.push("/")}
              onSubmitted={(req) => {
                setRequestId(req.id)
              }}
            />
          ) : (
            <div className="bg-white rounded-card border border-border p-6 shadow-card space-y-4">
              <AlertBanner
                tone="success"
                title="Request submitted"
                description={`Your request ${requestId} has been received and is awaiting dispatcher review.`}
              />
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Button variant="primary" size="lg" fullWidth onClick={handleTrack}>
                  Retrieve my request
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  fullWidth
                  onClick={() => {
                    setRequestId(null)
                    setTracked(null)
                  }}
                >
                  Submit another
                </Button>
              </div>
              {trackingError && (
                <AlertBanner tone="error" title="Tracking error" description={trackingError} />
              )}
              {tracked && (
                <div className="rounded-card border border-border bg-surface-app/60 p-4 space-y-1">
                  <p className="text-sm font-bold text-navy">Request details</p>
                  <p className="text-xs text-ink-secondary font-mono">{String(tracked.id ?? requestId)}</p>
                  <p className="text-xs text-ink-secondary">Status: {String(tracked.status ?? "unknown")}</p>
                  {tracked.address_text ? (
                    <p className="text-xs text-ink-secondary">Address: {String(tracked.address_text)}</p>
                  ) : null}
                  {tracked.priority ? (
                    <p className="text-xs text-ink-secondary">Priority: {String(tracked.priority)}</p>
                  ) : null}
                </div>
              )}
              <p className="text-xs text-ink-muted">
                Your guest session is stored in this browser. Refresh the page to keep tracking your request.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
