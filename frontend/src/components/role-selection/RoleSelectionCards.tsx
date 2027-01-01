"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { User, Shield, LayoutDashboard, Radio, Building2, Users } from "lucide-react"
import { Button } from "@/components/ui/Button"

interface RoleCard {
  key: string
  title: string
  description: string
  icon: typeof User | typeof Shield | typeof LayoutDashboard | typeof Radio | typeof Building2 | typeof Users
  href: string
}

const ROLES = [
  {
    key: "patient",
    title: "Patient",
    description: "Request emergency ambulance and track the journey",
    icon: User,
    href: "/patient",
  },
  {
    key: "dispatcher",
    title: "Dispatcher",
    description: "Assign crews and coordinate emergency response",
    icon: LayoutDashboard,
    href: "/dispatch",
  },
  {
    key: "emt",
    title: "Driver / EMT",
    description: "Accept assignments and update journey status",
    icon: Radio,
    href: "/driver",
  },
  {
    key: "hospital",
    title: "Hospital Staff",
    description: "Manage bed availability and acknowledge handovers",
    icon: Building2,
    href: "/hospital",
  },
  {
    key: "admin",
    title: "Admin",
    description: "System overview and user/role management",
    icon: Shield,
    href: "/admin",
  },
] as const

export function RoleSelectionCards() {
  const [selected, setSelected] = useState<string | null>(null)
  const router = useRouter()

  const handleSelect = (role: string) => {
    setSelected(role)
  }

  const handleContinue = async () => {
    if (!selected) return
    router.push(`/login?role=${selected}`)
  }

  return (
    <div className="space-y-6">
      {ROLES.map((role) => (
        <div
          key={role.key}
          className="bg-white rounded-2xl border border-border p-6 shadow-card hover:border-navy/40 transition-all"
        >
          <div className="h-12 w-12 rounded-2xl flex items-center justify-center mb-4 flex-shrink-0 bg-surface-app border border-border">
            <role.icon className="h-6 w-6 text-navy" aria-hidden="true" />
          </div>

          <h3 className="text-xl font-bold text-navy mb-1.5">{role.title}</h3>
          <p className="text-sm text-ink-secondary leading-relaxed">{role.description}</p>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleSelect(role.key)}
            disabled={selected === role.key}
            className="w-full justify-center"
          >
            {selected === role.key ? "Selected" : "Select role"}
          </Button>

          {selected === role.key && (
            <p className="text-xs text-ink-muted mt-2">
              You selected {role.title}. Continue to sign in below.
            </p>
          )}
        </div>
      ))}

      {selected && (
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={handleContinue}
          disabled={!selected}
        >
          Continue to {selected} sign in
        </Button>
      )}

      {!selected && (
        <p className="text-xs text-ink-secondary text-center">
          Select your role to continue
        </p>
      )}
    </div>
  )
}