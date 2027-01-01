"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight, User, Phone } from "lucide-react"
import { apiFetch, ROUTES } from "@/lib/api"
import { setGuestTokens } from "@/lib/auth"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { Button } from "@/components/ui/Button"
import { Logo } from "@/components/ui/Logo"

export default function GuestDetailsPage() {
  const router = useRouter()
  const [fullName, setFullName] = useState("")
  const [mobile, setMobile] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setInfo("")
    setLoading(true)
    try {
      const normalizedMobile = mobile
        .trim()
        .replace(/[\s()-]/g, "")
      const mobileNumber = /^[6-9]\d{9}$/.test(normalizedMobile)
        ? `+91${normalizedMobile}`
        : normalizedMobile
      const result = await apiFetch<{
        access_token: string
        refresh_token: string
      }>(
        ROUTES.GUEST_SESSION_CREATE,
        {
          method: "POST",
          body: JSON.stringify({
            full_name: fullName.trim(),
            mobile_number: mobileNumber,
          }),
        }
      )
      setGuestTokens(result.access_token, result.refresh_token)
      router.push("/guest/book")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create guest session.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface-app flex flex-col">
      <header className="h-16 bg-white border-b border-border px-4 sm:px-6 flex items-center justify-between">
        <Logo />
        <Link href="/" className="text-sm font-semibold text-navy hover:text-action">
          Back to home
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <h1 className="text-[28px] font-bold text-navy">Continue as Guest</h1>
            <p className="text-sm text-ink-secondary mt-1.5">
              Enter your details to continue with emergency ambulance booking.
            </p>
          </div>

          <div className="bg-white rounded-panel border border-border shadow-card p-6 space-y-4">
            {error && <AlertBanner tone="error" title="Error" description={error} />}
            {info && <AlertBanner tone="success" title="Status" description={info} />}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="fullName" className="block text-sm font-semibold text-navy mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={255}
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mobile" className="block text-sm font-semibold text-navy mb-1.5">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                  <input
                    id="mobile"
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+91 98765 43210"
                    autoComplete="tel"
                    required
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
                  />
                </div>
                <p className="text-xs text-ink-muted mt-1.5">
                  Use E.164 format, for example +919876543210.
                </p>
              </div>

              <p className="text-xs text-ink-muted">
                Your mobile number is collected for contact purposes and is not verified.
              </p>

              <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} disabled={loading}>
                Continue to Booking
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </form>
          </div>

          <div className="text-center text-sm text-ink-secondary">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-navy hover:text-action underline-offset-2 hover:underline">
              Sign in
            </Link>
            {" · "}
            <Link href="/register" className="font-semibold text-navy hover:text-action underline-offset-2 hover:underline">
              Create patient account
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
