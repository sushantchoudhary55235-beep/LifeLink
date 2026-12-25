"use client"

import { useState } from "react"
import Link from "next/link"
import { Menu, X } from "lucide-react"
import { Logo } from "@/components/ui/Logo"

const navLinks = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#smart-allocation", label: "Smart allocation" },
  { href: "/#coordination", label: "Coordination" },
  { href: "/patient?tab=track", label: "Track request" },
]

export default function Navbar() {
  const [open, setOpen] = useState(false)

  return (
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
          <Link
            href="/login"
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-control text-sm font-semibold text-navy hover:bg-surface-app transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/patient?tab=book"
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-control text-sm font-semibold bg-action hover:bg-action-hover text-white transition-colors"
          >
            Request ambulance
          </Link>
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
            <Link
              href="/patient?tab=book"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center min-h-[46px] rounded-control bg-action text-white text-sm font-semibold"
            >
              Request ambulance
            </Link>
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center min-h-[44px] rounded-control border border-border-strong text-navy text-sm font-semibold"
            >
              Sign in / Register
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
