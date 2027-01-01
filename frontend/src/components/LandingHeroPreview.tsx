"use client"

import Link from "next/link"
import { ArrowRight, MapPin } from "lucide-react"
import { SimulatedMap } from "@/components/ui/SimulatedMap"
import { StatusBadge } from "@/components/ui/Badge"
import { INITIAL_AMBULANCES, INITIAL_HOSPITALS, INITIAL_REQUESTS } from "@/lib/mock-data"
import { useDemo } from "@/lib/demo-store"

export function LandingHeroPreview() {
  const { jumpToScenario } = useDemo()

  const previewAmbulances = INITIAL_AMBULANCES.map((a) =>
    a.id === "amb-a12" ? { ...a, status: "enroute" as const, point: { x: 405, y: 318 } } : a
  )
  const previewRequests = INITIAL_REQUESTS.map((r) =>
    r.id === "LL-2048" ? { ...r, assignedAmbulanceId: "amb-a12", stage: "enroute_pickup" as const } : r
  )

  return (
    <div className="bg-white rounded-panel p-3 sm:p-4 shadow-elevated border border-white/10">
      <SimulatedMap
        ambulances={previewAmbulances}
        requests={previewRequests}
        hospitals={INITIAL_HOSPITALS.slice(0, 2)}
        focusRequestId="LL-2048"
        highlightedAmbulanceId="amb-a12"
        showControls={false}
        compactLabel="A-12 / Request LL-2048 · Simulated"
        heightClass="h-[250px] sm:h-[290px]"
      />
      <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold text-navy tabular-nums">6 min to pickup</span>
            <StatusBadge tone="available" label="En route" />
          </div>
          <p className="text-xs text-ink-secondary mt-0.5 flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
            Simulated demo data only — Unit A-12 · 24 Juniper Lane (Demo)
          </p>
        </div>
        <Link
          href="/patient?tab=track"
          onClick={() => jumpToScenario("driver_accepted")}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-control bg-navy text-white text-xs font-semibold hover:bg-navy-800 transition-colors shrink-0"
        >
          Open demo tracking
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
