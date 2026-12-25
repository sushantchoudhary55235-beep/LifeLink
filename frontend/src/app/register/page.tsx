import { Suspense } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import RegisterForm from "@/components/register"
import { Logo } from "@/components/ui/Logo"

export const metadata: Metadata = {
  title: "Create Patient Account | LifeLink",
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-surface-app flex flex-col">
      <header className="h-16 bg-white border-b border-border px-4 sm:px-6 flex items-center justify-between">
        <Logo />
        <Link href="/login" className="text-sm font-semibold text-navy hover:text-action">
          Sign in
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <h1 className="text-[28px] font-bold text-navy">Create your account</h1>
            <p className="text-sm text-ink-secondary mt-1.5">
              Save pickup locations, emergency contacts, and track requests easily.
            </p>
          </div>
          <div className="bg-white rounded-panel border border-border shadow-card p-6">
            <Suspense fallback={<div className="h-64 rounded-card bg-surface-muted animate-pulse" />}>
              <RegisterForm />
            </Suspense>
          </div>
          <p className="text-xs text-center text-ink-muted">
            Prototype demonstration · Not for real emergency use.
          </p>
        </div>
      </main>
    </div>
  )
}
