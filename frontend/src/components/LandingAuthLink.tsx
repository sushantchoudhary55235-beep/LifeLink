"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { useAuth } from "@/lib/auth-context"
import { workspaceForRole } from "@/lib/auth"

export function LandingAuthLink() {
  const { user, role, loading } = useAuth()
  const authenticated = !loading && !!user
  const href = authenticated
    ? workspaceForRole(role ?? user?.role) ?? "/patient"
    : "/login"
  const label = authenticated ? "Open your workspace" : "Sign in"

  return (
    <Link
      href={href}
      className="text-sm font-semibold text-navy hover:text-action inline-flex items-center gap-1 shrink-0"
    >
      {label}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  )
}