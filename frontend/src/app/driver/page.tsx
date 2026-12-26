import type { Metadata } from "next"
import { DriverWorkspace } from "@/components/driver/DriverWorkspace"

export const metadata: Metadata = {
  title: "Driver Workspace | LifeLink",
}

export default function DriverPage() {
  return <DriverWorkspace />
}
