"use client"

import { useEffect, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ShieldAlert } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { workspaceForRole, type CanonicalRole } from "@/lib/auth"
import { LoadingState } from "@/components/ui/EmptyState"

interface ProtectedRouteProps {
  allowedRoles: CanonicalRole[]
  children: ReactNode
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, role, loading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const allowKey = allowedRoles.join(",")
  const authorized = !!user && !!role && allowedRoles.includes(role)

  useEffect(() => {
    if (loading) return
    if (!user) {
      const search = typeof window !== "undefined" ? window.location.search : ""
      const next = `${pathname}${search}`
      router.replace(`/login?next=${encodeURIComponent(next)}`)
    }
  }, [loading, user, pathname, router])

  useEffect(() => {
    // Keep the allowKey dependency explicit so role list changes re-check access.
    void allowKey
  }, [allowKey])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-app p-6">
        <div className="w-full max-w-sm">
          <LoadingState label="Checking your session…" />
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-app p-6">
        <div className="w-full max-w-sm">
          <LoadingState label="Redirecting to sign in…" />
        </div>
      </div>
    )
  }

  if (!authorized) {
    const home = workspaceForRole(role)
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-app p-6">
        <div className="w-full max-w-md bg-white rounded-panel border border-border shadow-card p-6 text-center space-y-3">
          <div className="h-12 w-12 rounded-full bg-emergency-50 text-action flex items-center justify-center mx-auto">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-navy">Access not allowed</h1>
          <p className="text-sm text-ink-secondary">
            Your account role does not permit this workspace. You can continue in your own workspace.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            {home ? (
              <Link
                href={home}
                className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-control bg-navy text-white text-sm font-semibold"
              >
                Go to my workspace
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-control bg-navy text-white text-sm font-semibold"
              >
                Sign in
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex items-center justify-center min-h-[42px] px-4 rounded-control border border-border-strong text-navy text-sm font-semibold"
            >
              Back to landing page
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
