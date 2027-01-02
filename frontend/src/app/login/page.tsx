"use client"

import OtpLoginCard from "@/components/OtpLoginCard"
import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, User, LayoutDashboard, Radio, Building2, Shield } from "lucide-react"
import { ApiError } from "@/lib/api"
import { useAuth } from "@/lib/auth-context"
import { resolvePostLoginPath } from "@/lib/auth"
import { UserProfile } from "@/lib/user-api"
import { Logo } from "@/components/ui/Logo"
import { Button } from "@/components/ui/Button"
import { AlertBanner } from "@/components/ui/AlertBanner"
import { LoadingState } from "@/components/ui/EmptyState"

type RoleKey = "PATIENT" | "DISPATCHER" | "EMT" | "HOSPITAL_STAFF" | "ADMIN"

const ROLES: { key: RoleKey; title: string; description: string; icon: typeof User }[] = [
  { key: "PATIENT", title: "Patient", description: "Request emergency ambulance and track the journey.", icon: User },
  { key: "DISPATCHER", title: "Dispatcher", description: "Assign crews and coordinate emergency response.", icon: LayoutDashboard },
  { key: "EMT", title: "Driver / EMT", description: "Accept assignments and update journey status.", icon: Radio },
  { key: "HOSPITAL_STAFF", title: "Hospital Staff", description: "Manage bed availability and acknowledge handovers.", icon: Building2 },
  { key: "ADMIN", title: "Admin", description: "System overview and user/role management.", icon: Shield },
]

function RoleSelection({ onSelect }: { onSelect: (role: RoleKey) => void }) {
  return (
    <div className="space-y-3">
      {ROLES.map((role) => {
        const Icon = role.icon
        return (
          <button
            key={role.key}
            type="button"
            onClick={() => onSelect(role.key)}
            className="w-full text-left bg-white rounded-card border border-border hover:border-navy/40 p-4 shadow-card transition-all flex items-start gap-3"
          >
            <div className="h-10 w-10 rounded-control bg-surface-app border border-border flex items-center justify-center shrink-0 text-navy">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold text-navy">{role.title}</p>
              <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">{role.description}</p>
            </div>
          </button>
        )
      })}
    </div>
  )
}

function LoginForm({ selectedRole, onBack }: { selectedRole: RoleKey; onBack: () => void }) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const { login, user, loading: authLoading } = useAuth()
  const registered = searchParams.get("registered") === "true"
  const nextPath = searchParams.get("next")
  const sessionExpired = searchParams.get("expired") === "true"

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [errorTitle, setErrorTitle] = useState("Sign in failed")

  const roleInfo = ROLES.find((r) => r.key === selectedRole)

  useEffect(() => {
    if (authLoading || !user) return
    router.replace(resolvePostLoginPath(user.role, nextPath))
  }, [authLoading, user, nextPath, router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (!email.trim() || !password) {
      setErrorTitle("Missing details")
      setError("Enter both your email address and password to continue.")
      return
    }
    setLoading(true)
    setError("")

    try {
      const profile: UserProfile = await login(email.trim(), password, selectedRole)
      if (profile.role !== selectedRole) {
        throw new Error("ROLE_MISMATCH")
      }
      router.replace(resolvePostLoginPath(profile.role, nextPath))
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setErrorTitle("Sign in failed")
          setError("Invalid email or password. Check your details and try again.")
        } else if (err.status === 403) {
          setErrorTitle("Account cannot sign in")
          setError(err.detail)
        } else if (err.status === 422) {
          setErrorTitle("Check your details")
          setError(err.detail)
        } else {
          setErrorTitle("Sign in failed")
          setError(err.detail)
        }
      } else if (err instanceof Error && err.message === "ROLE_MISMATCH") {
        setErrorTitle("Access denied")
        setError(
          "This account is not authorized for the selected portal. " +
          "Please select the correct role or contact your administrator."
        )
      } else {
        setErrorTitle("Sign in failed")
        setError("Could not sign in. Check your connection and try again.")
      }
    } finally {
      setLoading(false)
    }
  }

  if (authLoading) {
    return <LoadingState label="Checking your session…" />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Signing in to
          </p>
          <p className="text-sm font-bold text-navy">{roleInfo?.title} portal</p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-info-700 hover:underline"
        >
          Change role
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {registered && (
          <AlertBanner
            tone="success"
            title="Account created"
            description="Sign in with your email and password."
          />
        )}
        {sessionExpired && !registered && (
          <AlertBanner
            tone="warning"
            title="Session ended"
            description="Your session expired. Sign in again to continue."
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
            required
            className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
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
            required
            className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
          />
        </div>

        {error && <AlertBanner tone="error" title={errorTitle} description={error} />}

       <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} disabled={loading}>
          Sign in
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </form>

      {(selectedRole === "PATIENT" || selectedRole === "EMT") && (
        <div className="pt-4 border-t border-border">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted text-center mb-3">
            Or sign in with Demo OTP
          </p>
          <OtpLoginCard
            defaultRole={selectedRole === "EMT" ? "driver" : "patient"}
            onSuccess={(data) => {
              const target = resolvePostLoginPath(data.role, nextPath)
              window.location.href = target
            }}
          />
        </div>
      )}
    </div>
  )
}

function LoginPageContent() {
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const roleParam = searchParams.get("role")
  const initialRole = roleParam
    ? (roleParam.toUpperCase() as RoleKey)
    : null
  const [selectedRole, setSelectedRole] = useState<RoleKey | null>(
    initialRole && ["PATIENT", "DISPATCHER", "EMT", "HOSPITAL_STAFF", "ADMIN"].includes(initialRole)
      ? initialRole
      : null
  )

  const registrationInfo = selectedRole
    ? {
        PATIENT: { text: "New patient? Create a patient account", label: "Create a patient account" },
        DISPATCHER: { text: "New dispatcher? Register as dispatcher", label: "Register as dispatcher" },
        EMT: { text: "New driver? Register as driver", label: "Register as driver" },
        HOSPITAL_STAFF: { text: "New hospital staff? Register as hospital staff", label: "Register as hospital staff" },
        ADMIN: { text: "New admin? Contact administrator", label: "Contact administrator" },
      }[selectedRole]
    : { text: "New patient? Create a patient account", label: "Create a patient account" }

  // If already authenticated, redirect to their workspace
  useEffect(() => {
    if (authLoading || !user) return
    const role = user.role
    const home = resolvePostLoginPath(role, searchParams.get("next"))
    window.location.href = home
  }, [authLoading, user, searchParams])

  if (authLoading) {
    return <LoadingState label="Checking your session…" />
  }

  if (user) {
    return <LoadingState label="Redirecting…" />
  }

  if (!selectedRole) {
    return (
      <>
        <RoleSelection onSelect={setSelectedRole} />
        <div className="mt-5 pt-5 border-t border-border text-center text-sm text-ink-secondary">
          New patient?{" "}
          <Link href="/register" className="font-semibold text-navy hover:text-action underline-offset-2 hover:underline">
            Create a patient account
          </Link>
        </div>
      </>
    )
  }

  return (
    <>
      <LoginForm selectedRole={selectedRole} onBack={() => setSelectedRole(null)} />
      <div className="mt-5 pt-5 border-t border-border text-center text-sm text-ink-secondary">
        {registrationInfo.text.split("?")[0]}?{" "}
        <Link
          href={`/register?role=${selectedRole}`}
          className="font-semibold text-navy hover:text-action underline-offset-2 hover:underline"
        >
          {registrationInfo.label}
        </Link>
      </div>
    </>
  )
}

export default function LoginPage() {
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
            <h1 className="text-[28px] font-bold text-navy">Sign in to LifeLink</h1>
            <p className="text-sm text-ink-secondary mt-1.5">
              Select your role, then enter your credentials.
            </p>
          </div>

          <div className="bg-white rounded-panel border border-border shadow-card p-6">
            <Suspense fallback={<div className="h-52 rounded-card bg-surface-muted animate-pulse" />}>
              <LoginPageContent />
            </Suspense>
          </div>

          <p className="text-xs text-center text-ink-muted">
            Simulated prototype environment · No real patient or emergency data is used.
          </p>
        </div>
      </main>
    </div>
  )
}