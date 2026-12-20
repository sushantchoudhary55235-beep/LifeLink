"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import { useRouter } from "next/navigation"
import { ROUTES } from "@/lib/api"
import { apiFetch } from "@/lib/api"
import { RegisterData, UserRole } from "@/lib/types"

const roleOptions: { value: UserRole; label: string }[] = [
  { value: "SYSTEM", label: "Patient / Citizen" },
  { value: "EMT", label: "Driver / EMT" },
  { value: "HOSPITAL_STAFF", label: "Hospital Staff" },
  { value: "DISPATCHER", label: "Dispatcher" },
  { value: "ADMIN", label: "Super Admin" },
]

export default function RegisterForm() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const presetRole = searchParams.get("role") as UserRole | null

  const [form, setForm] = useState<RegisterData>({
    email: "",
    password: "",
    first_name: "",
    last_name: "",
    phone: "",
    role: (presetRole ?? "SYSTEM") as UserRole,
    hospital_id: undefined,
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)

  const update = (field: keyof RegisterData) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }))

    // Normalize role value from select
    if (field === "role" && typeof e.target.value === "string") {
      setForm((prev) => ({ ...prev, role: e.target.value as UserRole }))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!form.email || !form.password || !form.first_name || !form.last_name) {
      setError("All required fields must be completed.")
      return
    }

    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.")
      return
    }

    setLoading(true)
    setError("")
    setSuccess(false)

    try {
      const payload: RegisterData = {
        ...form,
        role: form.role,
        hospital_id: form.hospital_id || undefined,
      }

      await apiFetch<{ detail?: string }>(ROUTES.REGISTER, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      setSuccess(true)
      // In a real build we would store tokens and redirect.
      // For now we show success and point to login.
      setTimeout(() => {
        router.push("/login?registered=true")
      }, 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed")
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="text-center py-6">
        <div className="w-12 h-12 rounded-full bg-emergency-100 flex items-center justify-center mx-auto mb-4 text-emergency-600">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <path d="M20 6L9 17l-5-5" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-slate-900 mb-1">
          Account created
        </h3>
        <p className="text-sm text-slate-600">
          Redirecting to sign in…
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="firstName" className="block text-sm font-medium text-slate-700 mb-1.5">
            First name
          </label>
          <input
            id="firstName"
            type="text"
            value={form.first_name}
            onChange={update("first_name")}
            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
            placeholder="Jane"
            required
          />
        </div>

        <div>
          <label htmlFor="lastName" className="block text-sm font-medium text-slate-700 mb-1.5">
            Last name
          </label>
          <input
            id="lastName"
            type="text"
            value={form.last_name}
            onChange={update("last_name")}
            className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
            placeholder="Doe"
            required
          />
        </div>
      </div>

      <div>
        <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={form.email}
          onChange={update("email")}
          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
          placeholder="you@example.com"
          required
        />
      </div>

      <div>
        <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-1.5">
          Phone (optional)
        </label>
        <input
          id="phone"
          type="tel"
          value={form.phone}
          onChange={update("phone")}
          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
          placeholder="+1-555-0000"
        />
      </div>

      <div className="relative">
        <label
          htmlFor="password"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Password
        </label>
        <input
          id="password"
          type="password"
          value={form.password}
          onChange={update("password")}
          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow pr-10"
          placeholder="At least 8 characters"
          required
          minLength={8}
        />
        <p className="absolute right-3 top-9 text-xs text-slate-500">8+ characters</p>
      </div>

      <div>
        <label htmlFor="role" className="block text-sm font-medium text-slate-700 mb-1.5">
          Role
        </label>
        <select
          id="role"
          value={form.role}
          onChange={(e) => update("role")(e)}
          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
        >
          {roleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-3 bg-emergency-50 border border-emergency-200 rounded-lg text-sm text-emergency-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-primary-600 hover:bg-primary-700 disabled:bg-primary-400 text-white font-medium py-2.5 rounded-lg transition-colors shadow-sm flex items-center justify-center gap-2"
      >
        {loading ? (
          <span className="w-5 h-5 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
        ) : (
          "Create Account"
        )}
      </button>

      <p className="text-sm text-slate-600 text-center">
        Demo accounts use the same demo password structure as the seed data. The
        authentication backend is being built — registration returns a placeholder
        response for now.
      </p>
    </form>
  )
}
