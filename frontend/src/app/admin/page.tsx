import type { Metadata } from "next"
import { AdminConsole } from "@/components/admin/AdminConsole"

export const metadata: Metadata = {
  title: "Super Admin | LifeLink",
}

export default function AdminPage() {
  return <AdminConsole />
}
