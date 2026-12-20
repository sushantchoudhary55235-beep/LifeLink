"use client"

import { useState, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { ROUTES } from "@/lib/api"
import { apiFetch } from "@/lib/api"
import { LoginCredentials, UserRole } from "@/lib/types"

const roleOptions: { value: UserRole | ""; label: string }[] = [
  { value: "DISPATCHER", label: "Dispatcher" },
  { value: "EMT", label: "Driver / EMT" },
  { value: "HOSPITAL_STAFF", label: "Hospital Staff" },
  { value: "ADMIN", label: "Super Admin" },
  { value: "SYSTEM", label: "Patient / Citizen" },
]

function LoginForm() {
  const searchParams = useSearchParams()
  const presetRole = searchParams.get("role") as UserRole | null

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState<UserRole | "">(presetRole ?? "")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      setError("Email and password are required.")
      return
    }

    setLoading(true)
    setError("")

    try {
      const credentials: LoginCredentials = {
        email,
        password,
        role: role || undefined,
      }

      await apiFetch(ROUTES.LOGIN, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      })

      // In a real build, the auth endpoint returns tokens and we redirect.
      // For now, the backend placeholder returns 200 with a detail message.
      // We show a success state and point to the login result.
      window.location.href = "/dashboard"
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
          required
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
          required
        />
      </div>

      <div>
        <label
          htmlFor="role"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Role (optional)
        </label>
        <select
          id="role"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole | "")}
          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-shadow"
        >
          <option value="">Select your role</option>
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
          "Sign In"
        )}
      </button>

      <p className="text-sm text-slate-600 text-center">
        Demo credentials exist in the seed data. The authentication backend is being
        built — login returns a placeholder response for now.
      </p>
    </form>
  )
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="lg:text-center">
          <div className="inline-flex items-center gap-2 bg-emergency-100 text-emergency-700 text-xs font-semibold px-3 py-1 rounded-full mb-6">
            <span className="w-2 h-2 bg-emergency-500 rounded-full" />
            LifeLink Demo
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Sign in</h1>
          <p className="text-slate-600 mb-8">
            Enter your credentials to access the LifeLink platform.
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 md:p-8">
          <Suspense fallback={<div className="animate-pulse h-52 bg-slate-100 rounded-lg" />}>
            <LoginForm />
          </Suspense>

          <div className="mt-6 relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-white text-slate-500">
                New to LifeLink?
              </span>
            </div>
          </div>

          <div className="mt-6">
            <Link
              href="/register"
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-medium py-2.5 rounded-lg transition-colors text-center"
            >
              Create an account
            </Link>
          </div>
        </div>

        <p className="mt-6 text-xs text-center text-slate-500">
          LifeLink is a prototype for demonstration purposes only. All data is
          simulated. Not for real emergency use.
        </p>
      </div>
    </div>
  )
}
