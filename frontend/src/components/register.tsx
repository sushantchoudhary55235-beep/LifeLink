"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { CheckCircle2, ArrowRight, User, LayoutDashboard, Radio, Building2 } from "lucide-react"
import { ApiError, apiFetch } from "@/lib/api"
import { useAuth } from "@/lib/auth-context"
import { resolvePostLoginPath } from "@/lib/auth"
import { Button } from "@/components/ui/Button"
import { AlertBanner } from "@/components/ui/AlertBanner"

type RoleKey = "PATIENT" | "DISPATCHER" | "EMT" | "HOSPITAL_STAFF"

const ROLES: { key: RoleKey; title: string }[] = [
  { key: "PATIENT", title: "Patient" },
  { key: "DISPATCHER", title: "Dispatcher" },
  { key: "EMT", title: "Driver / EMT" },
  { key: "HOSPITAL_STAFF", title: "Hospital Staff" },
]

interface HospitalOption {
  id: string
  name: string
}

export default function RegisterForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { register } = useAuth()

  const initialRole = (searchParams.get("role") || "PATIENT").toUpperCase() as RoleKey
  const [role, setRole] = useState<RoleKey>(
    ROLES.some((r) => r.key === initialRole) ? initialRole : "PATIENT"
  )

  const [form, setForm] = useState({
    email: "",
    password: "",
    confirm_password: "",
    first_name: "",
    last_name: "",
    phone: "",
    hospital_id: "",
  })

  const [hospitals, setHospitals] = useState<HospitalOption[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [errorTitle, setErrorTitle] = useState("Registration failed")
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (role !== "HOSPITAL_STAFF") return
    let cancelled = false
    async function load() {
      try {
        const data = await apiFetch<HospitalOption[]>("/api/v1/hospitals")
        if (!cancelled) setHospitals(data)
      } catch {
        if (!cancelled) setHospitals([])
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [role])

  const update =
    (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }))
    }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return

    if (!form.first_name.trim() || !form.last_name.trim() || !form.email.trim() || !form.password) {
      setErrorTitle("Missing details")
      setError("Complete all required fields before continuing.")
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setErrorTitle("Invalid email")
      setError("Enter a valid email address, for example you@example.com.")
      return
    }

    if (form.password.length < 8) {
      setErrorTitle("Password too short")
      setError("Password must be at least 8 characters long.")
      return
    }

    if (form.password !== form.confirm_password) {
      setErrorTitle("Passwords do not match")
      setError("Password and confirm password must match.")
      return
    }

    if (role === "HOSPITAL_STAFF" && !form.hospital_id) {
      setErrorTitle("Missing hospital")
      setError("Select a hospital to continue.")
      return
    }

    setLoading(true)
    setError("")

    try {
      const profile = await register({
        email: form.email.trim(),
        password: form.password,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim() || undefined,
        role,
        hospital_id: form.hospital_id || undefined,
      })
      setSuccess(true)
      setTimeout(() => {
        router.replace(resolvePostLoginPath(profile.role, null))
      }, 900)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setErrorTitle("Account already exists")
          setError(err.detail || "An account with this email already exists. Sign in instead.")
        } else if (err.status === 422 || err.status === 400) {
          setErrorTitle("Check your details")
          setError(err.detail)
        } else {
          setErrorTitle("Registration failed")
          setError(err.detail)
        }
      } else {
        setErrorTitle("Registration failed")
        setError("Could not create your account. Try again.")
      }
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="text-center py-6 space-y-3">
        <div className="h-12 w-12 rounded-full bg-teal-50 text-teal flex items-center justify-center mx-auto">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-navy">Account created</h2>
        <p className="text-sm text-ink-secondary">Opening your workspace…</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <div>
        <label className="block text-sm font-semibold text-navy mb-1.5">Account type</label>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as RoleKey)}
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy"
        >
          {ROLES.map((r) => (
            <option key={r.key} value={r.key}>
              {r.title}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="firstName" className="block text-sm font-semibold text-navy mb-1.5">
            First name
          </label>
          <input
            id="firstName"
            type="text"
            value={form.first_name}
            onChange={update("first_name")}
            placeholder="Alex"
            autoComplete="given-name"
            required
            className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
          />
        </div>
        <div>
          <label htmlFor="lastName" className="block text-sm font-semibold text-navy mb-1.5">
            Last name
          </label>
          <input
            id="lastName"
            type="text"
            value={form.last_name}
            onChange={update("last_name")}
            placeholder="Morgan"
            autoComplete="family-name"
            required
            className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="reg-email" className="block text-sm font-semibold text-navy mb-1.5">
          Email address
        </label>
        <input
          id="reg-email"
          type="email"
          value={form.email}
          onChange={update("email")}
          placeholder="you@example.com"
          autoComplete="email"
          required
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
        />
      </div>

      <div>
        <label htmlFor="reg-phone" className="block text-sm font-semibold text-navy mb-1.5">
          Callback phone number
        </label>
        <input
          id="reg-phone"
          type="tel"
          value={form.phone}
          onChange={update("phone")}
          placeholder="(202) 555-0148"
          autoComplete="tel"
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
        />
      </div>

      {role === "HOSPITAL_STAFF" && (
        <div>
          <label htmlFor="hospital" className="block text-sm font-semibold text-navy mb-1.5">
            Hospital
          </label>
          <select
            id="hospital"
            value={form.hospital_id}
            onChange={update("hospital_id")}
            className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy"
          >
            <option value="">Select a hospital</option>
            {hospitals.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="reg-password" className="block text-sm font-semibold text-navy mb-1.5">
          Password
        </label>
        <input
          id="reg-password"
          type="password"
          value={form.password}
          onChange={update("password")}
          placeholder="Minimum 8 characters"
          autoComplete="new-password"
          minLength={8}
          required
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
        />
      </div>

      <div>
        <label htmlFor="reg-confirm" className="block text-sm font-semibold text-navy mb-1.5">
          Confirm password
        </label>
        <input
          id="reg-confirm"
          type="password"
          value={form.confirm_password}
          onChange={update("confirm_password")}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          minLength={8}
          required
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
        />
      </div>

      {error && <AlertBanner tone="error" title={errorTitle} description={error} />}

      <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} disabled={loading}>
        Create account
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>

      <p className="text-sm text-center text-ink-secondary pt-1">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-navy hover:text-action hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  )
}
