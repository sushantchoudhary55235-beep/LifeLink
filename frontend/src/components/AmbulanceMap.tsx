"use client"

import { useEffect, useRef, useState } from "react"
import type { Ambulance } from "@/lib/types"

interface AmbulanceMapProps {
  ambulances: Ambulance[]
}

const VIEWPORT = {
  center: { lng: -73.9857, lat: 40.7484 },
  zoom: 12,
  width: 800,
  height: 500,
}

// Simple equirectangular projection for visualization
function project(lng: number, lat: number, zoom: number) {
  const scale = Math.pow(2, zoom)
  const x = ((lng + 180) / 360) * VIEWPORT.width * scale
  const y = ((90 - lat) / 180) * VIEWPORT.height * scale
  return { x, y }
}

// Inverse: pixel to lng/lat (for drag pan)
function _unproject(x: number, y: number, zoom: number) {
  const scale = Math.pow(2, zoom)
  const lng = (x / (VIEWPORT.width * scale)) * 360 - 180
  const lat = 90 - (y / (VIEWPORT.height * scale)) * 180
  return { lng, lat }
}

export function AmbulanceMap({ ambulances }: AmbulanceMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [dragPan, setDragPan] = useState({ x: 0, y: 0 })
  const [hoveredAmb, setHoveredAmb] = useState<string | null>(null)
  const animFrameRef = useRef<number>(0)

  // Pan by dragging
  useEffect(() => {
    let startX = 0
    let startY = 0
    let started = false

    const handleDown = (e: React.MouseEvent) => {
      started = true
      startX = e.clientX
      startY = e.clientY
    }

    const handleMove = (e: React.MouseEvent) => {
      if (!started) return
      const dx = e.clientX - startX
      const dy = e.clientY - startY
      setDragPan((p) => ({ x: p.x + dx, y: p.y + dy }))
      // reset start so continuous drag works
      // We accumulate instead
    }

    const handleUp = () => {
      started = false
    }

    const el = containerRef.current
    if (el) {
      el.addEventListener("mousedown", handleDown as unknown as EventListener)
      window.addEventListener("mousemove", handleMove as unknown as EventListener)
      window.addEventListener("mouseup", handleUp as unknown as EventListener)
    }
    return () => {
      if (el) {
        el.removeEventListener("mousedown", handleDown as unknown as EventListener)
      }
      window.removeEventListener("mousemove", handleMove as unknown as EventListener)
      window.removeEventListener("mouseup", handleUp as unknown as EventListener)
    }
  }, [])

  // Hover detection
  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const panX = dragPan.x
    const panY = dragPan.y

    for (const amb of ambulances) {
      if (amb.location_lng == null || amb.location_lat == null) continue
      const p = project(amb.location_lng, amb.location_lat, VIEWPORT.zoom)
      const sx = p.x + panX
      const sy = p.y + panY
      if (Math.abs(mx - sx) < 8 && Math.abs(my - sy) < 8) {
        setHoveredAmb(amb.call_sign)
        break
      }
    }
  }

  const handleCanvasMouseLeave = () => {
    setHoveredAmb(null)
  }

  // Draw loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const displayW = canvas.clientWidth
    const displayH = canvas.clientHeight
    canvas.width = displayW * dpr
    canvas.height = displayH * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const draw = () => {
      const w = displayW
      const h = displayH
      const panX = dragPan.x
      const panY = dragPan.y

      // Background
      ctx.fillStyle = "#0f172a"
      ctx.fillRect(0, 0, w, h)

      // Grid lines (longitude/latitude)
      ctx.strokeStyle = "#1e293b"
      ctx.lineWidth = 1
      const gridSpacing = 60
      for (let gx = -(panX % gridSpacing); gx < w; gx += gridSpacing) {
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.lineTo(gx, h)
        ctx.stroke()
      }
      for (let gy = -(panY % gridSpacing); gy < h; gy += gridSpacing) {
        ctx.beginPath()
        ctx.moveTo(0, gy)
        ctx.lineTo(w, gy)
        ctx.stroke()
      }

      // Status color map
      const statusColors: Record<string, string> = {
        available: "#22c55e",
        assigned: "#3b82f6",
        enroute_scene: "#eab308",
        on_scene: "#f97316",
        transporting: "#ef4444",
        at_hospital: "#a855f7",
        returning: "#06b6d4",
        maintenance: "#6b7280",
        out_of_service: "#7f1d1d",
      }

      // Draw ambulance markers
      for (const amb of ambulances) {
        if (amb.location_lng == null || amb.location_lat == null) continue
        const p = project(amb.location_lng, amb.location_lat, VIEWPORT.zoom)
        const sx = p.x + panX
        const sy = p.y + panY

        // Skip if off screen (with margin)
        if (sx < -30 || sx > w + 30 || sy < -30 || sy > h + 30) continue

        const color = statusColors[amb.status] ?? "#6b7280"
        const radius = 8

        // Glow
        const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 2.5)
        glow.addColorStop(0, color + "60")
        glow.addColorStop(1, color + "00")
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(sx, sy, radius * 2.5, 0, Math.PI * 2)
        ctx.fill()

        // Marker circle
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(sx, sy, radius, 0, Math.PI * 2)
        ctx.fill()

        // Border
        ctx.strokeStyle = "#ffffff"
        ctx.lineWidth = 2
        ctx.stroke()

        // Call sign label
        ctx.fillStyle = "#f8fafc"
        ctx.font = "11px ui-monospace, monospace"
        ctx.textAlign = "center"
        ctx.fillText(amb.call_sign, sx, sy - radius - 6)

        // Status label
        ctx.fillStyle = "#94a3b8"
        ctx.font = "10px ui-monospace, monospace"
        ctx.fillText(amb.status.replace("_", " "), sx, sy + radius + 14)
      }

      // Hover tooltip
      if (hoveredAmb) {
        const amb = ambulances.find((a) => a.call_sign === hoveredAmb)
        if (amb && amb.location_lng != null && amb.location_lat != null) {
          const p = project(amb.location_lng, amb.location_lat, VIEWPORT.zoom)
          const sx = p.x + panX
          const sy = p.y + panY
          const tooltip = `${amb.call_sign} — ${amb.status.replace("_", " ")}`
          ctx.fillStyle = "rgba(15,23,42,0.95)"
          ctx.strokeStyle = "#3b82f6"
          ctx.lineWidth = 1
          const tw = ctx.measureText(tooltip).width + 16
          const th = 28
          let tx = sx - tw / 2
          let ty = sy - 40
          if (tx < 4) tx = 4
          if (tx + tw > w - 4) tx = w - tw - 4
          if (ty < 4) ty = sy + 14
          ctx.beginPath()
          ctx.roundRect(tx, ty, tw, th, 6)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = "#f8fafc"
          ctx.font = "12px ui-monospace, monospace"
          ctx.textAlign = "center"
          ctx.fillText(tooltip, tx + tw / 2, ty + 18)
        }
      }

      animFrameRef.current = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      cancelAnimationFrame(animFrameRef.current)
    }
  }, [ambulances, dragPan, hoveredAmb, VIEWPORT.zoom])

  // Reset zoom/pan
  const handleDoubleClick = () => {
    setDragPan({ x: 0, y: 0 })
  }

  // Instructions overlay
  return (
    <div>
      <div
        ref={containerRef}
        className="relative h-full w-full rounded border border-gray-700 bg-gray-900 overflow-hidden cursors-grab active:cursor-grabbing"
        onDoubleClick={handleDoubleClick}
      >
        <canvas
          ref={canvasRef}
          className="h-full w-full"
          onMouseMove={handleCanvasMouseMove}
          onMouseLeave={handleCanvasMouseLeave}
        />
        {ambulances.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-gray-500 text-sm">
            No ambulances to display
          </div>
        )}
        {/* Controls */}
        <div className="absolute bottom-2 left-2 flex gap-1">
          <button
            className="px-2 py-1 text-xs bg-gray-800 text-gray-300 rounded border border-gray-600 hover:bg-gray-700"
            onClick={() => setDragPan((p) => ({ x: p.x - 30, y: p.y }))}
          >
            ←
          </button>
        </div>
        <div className="absolute bottom-2 right-2 flex gap-1">
          <button
            className="px-2 py-1 text-xs bg-gray-800 text-gray-300 rounded border border-gray-600 hover:bg-gray-700"
            onClick={() => setDragPan((p) => ({ x: p.x + 30, y: p.y }))}
          >
            →
          </button>
          <button
            className="px-2 py-1 text-xs bg-gray-800 text-gray-300 rounded border border-gray-600 hover:bg-gray-700"
            onClick={() => setDragPan((p) => ({ x: p.x, y: p.y - 30 }))}
          >
            ↑
          </button>
          <button
            className="px-2 py-1 text-xs bg-gray-800 text-gray-300 rounded border border-gray-600 hover:bg-gray-700"
            onClick={() => setDragPan((p) => ({ x: p.x, y: p.y + 30 }))}
          >
            ↓
          </button>
          <button
            className="px-2 py-1 text-xs bg-gray-800 text-gray-300 rounded border border-gray-600 hover:bg-gray-700"
            onClick={handleDoubleClick}
          >
            Reset
          </button>
        </div>
        <div className="absolute top-2 left-2 text-xs text-gray-500 bg-gray-900/80 px-2 py-1 rounded border border-gray-700">
          Drag to pan · Double-click to reset
        </div>
      </div>
    </div>
  )
}
