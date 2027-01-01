import type { Metadata } from "next"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import { HospitalPortal } from "@/components/hospital/HospitalPortal"

export const metadata: Metadata = {
  title: "Hospital Portal | LifeLink",
}

export default function HospitalPage() {
  return (
    <ProtectedRoute allowedRoles={["HOSPITAL_STAFF"]}>
      <HospitalPortal />
    </ProtectedRoute>
  )
}
