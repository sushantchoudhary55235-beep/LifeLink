import { Suspense } from "react"
import type { Metadata } from "next"
import { PatientPortal } from "@/components/patient/PatientPortal"
import { LoadingState } from "@/components/ui/EmptyState"

export const metadata: Metadata = {
  title: "Patient Portal | LifeLink",
}

export default function PatientPage() {
  return (
    <Suspense fallback={<div className="p-8"><LoadingState label="Loading patient portal…" /></div>}>
      <PatientPortal />
    </Suspense>
  )
}
