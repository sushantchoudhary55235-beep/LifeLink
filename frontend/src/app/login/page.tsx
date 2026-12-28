"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, ShieldCheck } from "lucide-react"
import { apiFetch, ROUTES } from "@/lib/api"
import { setTokens, decodeJwt } from "@/lib/auth"
import type { LoginCredentials, UserRole } from "@/lib/types"
import { Logo } from "@/components/ui/Logo"
import { Button } from "@/components/ui/Button"
import { AlertBanner } from "@/components/ui/AlertBanner"

const demoPortals = [
  { label: "Patient", href: "/patient", role: "PATIENT" as UserRole, desc: "Book & track" },
  { label: "Dispatcher", href: "/dispatch", role: "DISPATCHER" as UserRole, desc: "Queue & assign" },
  { label: "Driver / EMT", href: "/driver", role: "EMT" as UserRole, desc: "Field status" },
  { label: "Hospital", href: "/hospital", role: "HOSPITAL_STAFF" as UserRole, desc: "Beds & handover" },
  { label: "Super Admin", href: "/admin", role: "ADMIN" as UserRole, desc: "System ops" },
]

function LoginForm() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const registered = searchParams.get("registered") === "true"
  const presetRole = searchParams.get("role")

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<string>(presetRole ?? "")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const routeByRole = (r: string) => {
    switch (r.toLowerCase()) {
      case "dispatcher":
        return "/dispatch"
      case "emt":
      case "driver":
        return "/driver"
      case "hospital_staff":
      case "hospital":
        return "/hospital"
      case "admin":
        return "/admin"
      default:
        return "/patient"
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      setError("Enter both your email address and password to continue.")
      return
    }
    setLoading(true)
    setError("")

    try {
      const credentials: LoginCredentials = {
        email,
        password,
        role: (role || undefined) as UserRole | undefined,
      }
      const response = await apiFetch<{ access_token: string; refresh_token?: string }>(
        ROUTES.LOGIN,
        {
          method: "POST",
          body: JSON.stringify(credentials),
        }
      )
      setTokens(response.access_token, response.refresh_token)
      const decodedRole = decodeJwt(response.access_token)?.role ?? role
      router.push(routeByRole(decodedRole))
    } catch {
      setError(
        "Unable to reach the authentication server right now. Use a demo workspace below to explore the frontend prototype."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {registered && (
        <AlertBanner
          tone="success"
          title="Account created"
          description="Sign in with your email and password, or open the Patient demo portal."
        />
      )}

      <div>
        <label htmlFor="email" className="block text-sm font-semibold text-navy mb-1.5">
          Email address
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
          required
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-semibold text-navy mb-1.5">
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          autoComplete="current-password"
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
          required
        />
      </div>

      <div>
        <label htmlFor="role" className="block text-sm font-semibold text-navy mb-1.5">
          Portal (optional)
        </label>
        <select
          id="role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
        >
          <option value="">Patient portal (default)</option>
          <option value="DISPATCHER">Dispatcher console</option>
          <option value="EMT">Driver / EMT workspace</option>
          <option value="HOSPITAL_STAFF">Hospital portal</option>
          <option value="ADMIN">Super Admin</option>
        </select>
      </div>

      {error && <AlertBanner tone="warning" title="Sign in unavailable" description={error} />}

      <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
        Sign in
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </form>
  )
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-surface-app flex flex-col">
      <header className="h-16 bg-white border-b border-border px-4 sm:px-6 flex items-center justify-between">
        <Logo />
        <Link
          href="/patient?tab=book"
          className="text-sm font-semibold text-action hover:text-action-hover"
        >
          Request ambulance
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <h1 className="text-[28px] font-bold text-navy">Sign in to LifeLink</h1>
            <p className="text-sm text-ink-secondary mt-1.5">
              Patients sign in with their account. Operational staff use authorized portals.
            </p>
          </div>

          <div className="bg-white rounded-panel border border-border shadow-card p-6">
            <Suspense fallback={<div className="h-52 rounded-card bg-surface-muted animate-pulse" />}>
              <LoginForm />
            </Suspense>

            <div className="mt-5 pt-5 border-t border-border text-center text-sm text-ink-secondary">
              New patient?{" "}
              <Link href="/register" className="font-semibold text-navy hover:text-action underline-offset-2 hover:underline">
                Create a patient account
              </Link>
            </div>
          </div>

          {/* Demo Workspace Quick Access */}
          <div className="bg-white rounded-card border border-border p-4 shadow-card">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="h-4 w-4 text-teal" aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-wider text-navy">
                Explore Demo Workspaces (No login required)
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {demoPortals.map((dp) => (
                <Link
                  key={dp.href}
                  href={dp.href}
                  className="rounded-control border border-border bg-surface-app hover:bg-navy-50 hover:border-navy/30 px-3 py-2.5 transition-colors"
                >
                  <p className="text-xs font-bold text-navy">{dp.label}</p>
                  <p className="text-[11px] text-ink-muted">{dp.desc}</p>
                </Link>
              ))}
            </div>
          </div>

          <p className="text-xs text-center text-ink-muted">
            Simulated prototype environment · No real patient or emergency data is used.
          </p>
        </div>
      </main>
    </div>
  )
}
