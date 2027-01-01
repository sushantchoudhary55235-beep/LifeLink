import type { Metadata } from "next"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import { DispatcherConsole } from "@/components/dispatcher/DispatcherConsole"

export const metadata: Metadata = {
  title: "Dispatcher Console | LifeLink",
}

export default function DispatchPage() {
  return (
    <ProtectedRoute allowedRoles={["DISPATCHER"]}>
      <DispatcherConsole />
    </ProtectedRoute>
  )
}
