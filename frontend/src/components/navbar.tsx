"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Menu, X, LogOut, Phone } from "lucide-react"
import { Logo } from "@/components/ui/Logo"
import { useAuth } from "@/lib/auth-context"
import { workspaceForRole } from "@/lib/auth"

const navLinks = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#smart-allocation", label: "Smart allocation" },
  { href: "/#coordination", label: "Coordination" },
  { href: "/patient?tab=track", label: "Track request" },
]

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [choiceOpen, setChoiceOpen] = useState(false)
  const router = useRouter()
  const { user, role, loading, logout } = useAuth()
  const authenticated = !loading && !!user
  const workspaceHref = workspaceForRole(role ?? user?.role) ?? "/patient"

  const handleLogout = async () => {
    await logout()
    setOpen(false)
  }

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-border">
      <div className="ll-container h-16 flex items-center justify-between gap-4">
        <Logo theme="light" />

        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-ink-secondary hover:text-navy transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          {authenticated ? (
            <>
              <span className="text-sm font-medium text-ink-secondary truncate max-w-[160px]">
                {user?.first_name ?? "Account"}
              </span>
              <Link
                href={workspaceHref}
                className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-control text-sm font-semibold text-navy hover:bg-surface-app transition-colors"
              >
                My workspace
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-control text-sm font-semibold text-navy hover:bg-surface-app transition-colors"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-control text-sm font-semibold text-navy hover:bg-surface-app transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-control text-sm font-semibold text-navy hover:bg-surface-app transition-colors"
              >
                Create patient account
              </Link>
              <button
                type="button"
                onClick={() => setChoiceOpen(true)}
                className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-control text-sm font-semibold bg-action hover:bg-action-hover text-white transition-colors"
              >
                Request ambulance
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          className="md:hidden h-11 w-11 -mr-1.5 inline-flex items-center justify-center rounded-control text-navy hover:bg-surface-app"
        >
          {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-border bg-white px-4 py-4 space-y-2">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="flex items-center min-h-[44px] px-3 rounded-control text-sm font-medium text-navy hover:bg-surface-app"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-border flex flex-col gap-2">
            {authenticated ? (
              <>
                <Link
                  href={workspaceHref}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-center min-h-[46px] rounded-control bg-action text-white text-sm font-semibold"
                >
                  My workspace
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center min-h-[44px] rounded-control border border-border-strong text-navy text-sm font-semibold"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setChoiceOpen(true)
                  }}
                  className="flex items-center justify-center min-h-[46px] rounded-control bg-action text-white text-sm font-semibold"
                >
                  Request ambulance
                </button>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-center min-h-[44px] rounded-control border border-border-strong text-navy text-sm font-semibold"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-center min-h-[44px] rounded-control border border-border-strong text-navy text-sm font-semibold"
                >
                  Create patient account
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>

      {choiceOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-white rounded-panel border border-border shadow-elevated p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-navy">How would you like to continue?</h2>
              <p className="text-sm text-ink-secondary">
                Choose how to request an ambulance. You can continue as a guest without creating an account.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setChoiceOpen(false)
                  router.push("/guest")
                }}
                className="flex items-center justify-center gap-2 min-h-[46px] rounded-control bg-action text-white text-sm font-semibold"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Continue as guest
              </button>
              <Link
                href="/login"
                onClick={() => setChoiceOpen(false)}
                className="flex items-center justify-center min-h-[46px] rounded-control border border-border-strong text-navy text-sm font-semibold"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                onClick={() => setChoiceOpen(false)}
                className="flex items-center justify-center min-h-[46px] rounded-control border border-border-strong text-navy text-sm font-semibold"
              >
                Create patient account
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setChoiceOpen(false)}
              className="w-full text-sm font-semibold text-ink-secondary hover:text-navy"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  )
}