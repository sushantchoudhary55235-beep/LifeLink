"use client"

import { useState } from "react"

export function AmbulanceHeroImage() {
  const [failed, setFailed] = useState(false)

  return (
    <div className="absolute inset-0 -z-10 bg-slate-950">
      {!failed && (
        <img
          src="/images/hero-ambulance.jpg"
          alt="Ambulance"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/90 via-slate-950/70 to-slate-950/35" />
    </div>
  )
}