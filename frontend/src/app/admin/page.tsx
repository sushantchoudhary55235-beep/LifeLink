import type { Metadata } from "next"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import { AdminConsole } from "@/components/admin/AdminConsole"

export const metadata: Metadata = {
  title: "Super Admin | LifeLink",
}

export default function AdminPage() {
  return (
    <ProtectedRoute allowedRoles={["ADMIN"]}>
      <AdminConsole />
    </ProtectedRoute>
  )
}
