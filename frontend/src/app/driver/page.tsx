import type { Metadata } from "next"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import { DriverWorkspace } from "@/components/driver/DriverWorkspace"

export const metadata: Metadata = {
  title: "Driver Workspace | LifeLink",
}

export default function DriverPage() {
  return (
    <ProtectedRoute allowedRoles={["EMT"]}>
      <DriverWorkspace />
    </ProtectedRoute>
  )
}
