import { Suspense } from "react"
import type { Metadata } from "next"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import { PatientPortal } from "@/components/patient/PatientPortal"
import { LoadingState } from "@/components/ui/EmptyState"

export const metadata: Metadata = {
  title: "Request Ambulance | LifeLink",
}

export default function EmergencyPage() {
  return (
    <ProtectedRoute allowedRoles={["PATIENT"]}>
      <Suspense fallback={<div className="p-8"><LoadingState label="Loading booking form…" /></div>}>
        <PatientPortal defaultTab="book" />
      </Suspense>
    </ProtectedRoute>
  )
}
