import type { Metadata } from "next"
import { HospitalPortal } from "@/components/hospital/HospitalPortal"

export const metadata: Metadata = {
  title: "Hospital Portal | LifeLink",
}

export default function HospitalPage() {
  return <HospitalPortal />
}
