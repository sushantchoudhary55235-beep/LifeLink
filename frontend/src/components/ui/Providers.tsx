"use client"

import type { ReactNode } from "react"
import { DemoProvider } from "@/lib/demo-store"
import { AuthProvider } from "@/lib/auth-context"
import { ToastProvider } from "@/components/ui/Toast"

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <DemoProvider>
        <ToastProvider>{children}</ToastProvider>
      </DemoProvider>
    </AuthProvider>
  )
}
