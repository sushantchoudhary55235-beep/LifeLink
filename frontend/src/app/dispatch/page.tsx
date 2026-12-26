import type { Metadata } from "next"
import { DispatcherConsole } from "@/components/dispatcher/DispatcherConsole"

export const metadata: Metadata = {
  title: "Dispatcher Console | LifeLink",
}

export default function DispatchPage() {
  return <DispatcherConsole />
}
