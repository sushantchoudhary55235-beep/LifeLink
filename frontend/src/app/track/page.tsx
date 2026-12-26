import { Suspense } from "react"
import type { Metadata } from "next"
import { PatientPortal } from "@/components/patient/PatientPortal"
import { LoadingState } from "@/components/ui/EmptyState"

export const metadata: Metadata = {
  title: "Track Ambulance | LifeLink",
}

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="p-8"><LoadingState label="Loading tracking view…" /></div>}>
      <PatientPortal defaultTab="track" />
    </Suspense>
  )
}
