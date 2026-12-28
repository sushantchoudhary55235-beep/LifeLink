"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckCircle2, ArrowRight } from "lucide-react"
import { apiFetch, ROUTES } from "@/lib/api"
import { setTokens } from "@/lib/auth"
import type { RegisterData } from "@/lib/types"
import { Button } from "@/components/ui/Button"
import { AlertBanner } from "@/components/ui/AlertBanner"

export default function RegisterForm() {
  const router = useRouter()

  const [form, setForm] = useState<RegisterData>({
    email: "",
    password: "",
    first_name: "",
    last_name: "",
    phone: "",
    role: "PATIENT",
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)

  const update =
    (field: keyof RegisterData) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }))
    }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!form.first_name.trim() || !form.last_name.trim() || !form.email.trim() || !form.password) {
      setError("Complete all required fields before continuing.")
      return
    }

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters long.")
      return
    }

    setLoading(true)
    setError("")

    try {
      const response = await apiFetch<{ access_token: string; refresh_token?: string }>(
        ROUTES.REGISTER,
        {
          method: "POST",
          body: JSON.stringify(form),
        }
      )
      setTokens(response.access_token, response.refresh_token)
      setSuccess(true)
      setTimeout(() => router.push("/patient"), 1200)
    } catch {
      setError(
        "Unable to reach the registration API right now. You can continue exploring the Patient portal directly in demo mode."
      )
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
        <p className="text-sm text-ink-secondary">Redirecting to sign in…</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
        />
      </div>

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
          minLength={8}
          required
          className="w-full min-h-[44px] px-3.5 rounded-control border border-border-strong bg-white text-sm text-navy placeholder:text-ink-muted focus:border-info focus:ring-2 focus:ring-info-100 outline-none"
        />
      </div>

      <AlertBanner
        tone="info"
        title="Patient registration only"
        description="Dispatchers, drivers, hospital staff, and administrators enter through authorized role portals."
      />

      {error && (
        <AlertBanner
          tone="warning"
          title="Registration offline"
          description={error}
          action={
            <Link
              href="/patient"
              className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-control bg-navy text-white text-xs font-semibold"
            >
              Open Patient Demo
            </Link>
          }
        />
      )}

      <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
        Create patient account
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
