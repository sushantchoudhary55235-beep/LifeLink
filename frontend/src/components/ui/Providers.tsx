"use client"

import type { ReactNode } from "react"
import { DemoProvider } from "@/lib/demo-store"
import { ToastProvider } from "@/components/ui/Toast"

export function Providers({ children }: { children: ReactNode }) {
  return (
    <DemoProvider>
      <ToastProvider>{children}</ToastProvider>
    </DemoProvider>
  )
}
