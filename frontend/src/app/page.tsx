import Link from "next/link"
import type { Metadata } from "next"
import {
  Activity,
  Ambulance,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Compass,
  Navigation,
  Radio,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
} from "lucide-react"
import Navbar from "@/components/navbar"
import Footer from "@/components/footer"
import { LandingHeroPreview } from "@/components/LandingHeroPreview"

export const metadata: Metadata = {
  title: "LifeLink | Emergency care, connected.",
}

const journeySteps = [
  {
    num: "01",
    title: "Request",
    desc: "Patient shares pickup location and reported situation.",
    icon: Smartphone,
  },
  {
    num: "02",
    title: "Assign",
    desc: "Dispatcher reviews suitable units and assigns a crew.",
    icon: Radio,
  },
  {
    num: "03",
    title: "Track",
    desc: "Crew confirms and moves to pickup with live updates.",
    icon: Navigation,
  },
  {
    num: "04",
    title: "Handover",
    desc: "Receiving hospital acknowledges and confirms arrival.",
    icon: Building2,
  },
]

const allocationFactors = [
  {
    title: "Pickup proximity",
    description:
      "Ranks eligible units by simulated travel distance and pickup ETA so dispatchers immediately spot the closest ready crew.",
    icon: Compass,
  },
  {
    title: "Vehicle capabilities",
    description:
      "Matches Advanced or Basic Life Support equipment (oxygen, ECG monitor, defibrillator, stretcher) to the reported emergency.",
    icon: Ambulance,
  },
  {
    title: "Crew availability",
    description:
      "Only surfaces units with an active crew on duty. Assignment stays pending until the driver explicitly acknowledges.",
    icon: UserCheck,
  },
  {
    title: "Hospital readiness",
    description:
      "Considers receiving emergency department availability, ICU capacity, and diversion status before confirming transport.",
    icon: Building2,
  },
]

const checkpoints = [
  {
    eyebrow: "01 / PATIENT",
    title: "Request an ambulance",
    desc: "Confirm pickup location, share reported details, and submit LL-2048.",
    href: "/patient?tab=book",
    cta: "Open booking flow",
  },
  {
    eyebrow: "02 / DISPATCH",
    title: "Compare and assign",
    desc: "Review incoming queue, compare eligible units, and assign A-12 or B-07.",
    href: "/dispatch",
    cta: "Open dispatcher console",
  },
  {
    eyebrow: "03 / TRACK",
    title: "Follow the journey",
    desc: "Track crew progress from pickup through driver updates to hospital handover.",
    href: "/patient?tab=track",
    cta: "Open live tracking",
  },
]

const workspaces = [
  {
    title: "Patient App",
    desc: "Emergency booking, pickup confirmation, live simulated tracking map, journey timeline, and request history.",
    href: "/patient",
    icon: Smartphone,
    accent: "bg-emergency-50 text-action border-emergency-200",
  },
  {
    title: "Dispatcher Console",
    desc: "Request queue, priority filters, recommended unit comparison, interactive operational map, and hospital readiness.",
    href: "/dispatch",
    icon: Radio,
    accent: "bg-navy-50 text-navy border-navy-100",
  },
  {
    title: "Driver / EMT Workspace",
    desc: "Duty availability toggle, incoming assignment acceptance, step-by-step journey updates, and trip history.",
    href: "/driver",
    icon: Ambulance,
    accent: "bg-info-50 text-info-700 border-info-200",
  },
  {
    title: "Hospital Portal",
    desc: "Bed availability, diversion readiness, incoming patient acknowledgement, and completed handover records.",
    href: "/hospital",
    icon: Building2,
    accent: "bg-teal-50 text-teal-700 border-teal-200",
  },
  {
    title: "Super Admin",
    desc: "System overview, users and roles, ambulance fleet, hospital directory, audit logs, and operational settings.",
    href: "/admin",
    icon: ShieldCheck,
    accent: "bg-slate-100 text-navy border-border-strong",
  },
]

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-surface-app">
      <Navbar />

      <main className="flex-1">
        {/* Hero — Dark Navy #101D32 matching Figma Sheet 1 */}
        <section className="bg-navy text-white border-b border-navy-800">
          <div className="ll-container py-12 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-semibold tracking-wide uppercase text-slate-200">
                  <span className="h-2 w-2 rounded-full bg-teal" aria-hidden="true" />
                  Emergency Coordination Platform · Demo
                </div>

                <h1 className="text-[36px] sm:text-[44px] lg:text-[48px] font-bold leading-[1.1] tracking-tight text-white">
                  Emergency care,
                  <br />
                  connected.
                </h1>

                <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                  Connecting emergencies to timely care. One clear experience for
                  patients, dispatch, ambulance crews, and hospital teams.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Link
                    href="/patient?tab=book"
                    className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-control bg-action hover:bg-action-hover text-white text-[15px] font-semibold transition-colors shadow-sm"
                  >
                    Request ambulance
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/patient?tab=track"
                    className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-control bg-white/10 hover:bg-white/15 border border-white/20 text-white text-[15px] font-semibold transition-colors"
                  >
                    Track existing request
                  </Link>
                </div>

                <p className="text-xs text-slate-400">
                  Simulated demonstration environment. If this is a real emergency, call your local emergency number.
                </p>
              </div>

              <div className="lg:col-span-6">
                <LandingHeroPreview />
              </div>
            </div>

            {/* 4-Step Emergency Care Journey Strip */}
            <div className="mt-12 lg:mt-16 pt-8 border-t border-white/15">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 mb-5">
                The Emergency Care Journey
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {journeySteps.map((step) => {
                  const Icon = step.icon
                  return (
                    <div key={step.num} className="flex items-start gap-3">
                      <div className="h-10 w-10 rounded-control bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-white">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-400 tabular-nums">{step.num}</p>
                        <h2 className="text-base font-semibold text-white">{step.title}</h2>
                        <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{step.desc}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Demo Checkpoints — matching Figma Sheet 2 banner */}
        <section className="py-10 bg-white border-b border-border">
          <div className="ll-container">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 mb-1">
                  Interactive Demonstration
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-navy">
                  From emergency request to coordinated care.
                </h2>
                <p className="text-sm text-ink-secondary mt-1 max-w-2xl">
                  One shared request ID (<span className="font-mono font-semibold text-navy">LL-2048</span>) flows across
                  patient, dispatcher, driver, and hospital views using local simulated state.
                </p>
              </div>
              <Link
                href="/login"
                className="text-sm font-semibold text-navy hover:text-action inline-flex items-center gap-1 shrink-0"
              >
                Sign in / Switch account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {checkpoints.map((cp) => (
                <Link
                  key={cp.eyebrow}
                  href={cp.href}
                  className="group flex flex-col justify-between rounded-card border border-border bg-surface-app hover:bg-white hover:border-navy/40 p-5 transition-all"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      {cp.eyebrow}
                    </p>
                    <h3 className="text-base font-bold text-navy mt-1.5">{cp.title}</h3>
                    <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">{cp.desc}</p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-sm font-semibold text-navy group-hover:text-action">
                    <span>{cp.cta}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-14 lg:py-20">
          <div className="ll-container">
            <div className="max-w-2xl mb-10">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                Workflow
              </p>
              <h2 className="text-[28px] font-bold text-navy">
                Calm by default. Urgent only when it matters.
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary mt-2 leading-relaxed">
                Every status is stated in plain language. LifeLink never implies an ambulance has been
                dispatched until a dispatcher assigns a unit and the crew accepts.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  step: "01",
                  title: "Guided emergency booking",
                  desc: "Pickup location and callback contact come first. Emergency categories capture context without claiming a diagnosis.",
                  icon: ClipboardList,
                },
                {
                  step: "02",
                  title: "Human-in-the-loop dispatch",
                  desc: "Dispatchers see eligible nearby units ranked with clear reasoning—and retain full manual override at every step.",
                  icon: Users,
                },
                {
                  step: "03",
                  title: "Shared live status & handover",
                  desc: "Patients track simulated position with timestamps, drivers update stages while parked, and hospitals confirm readiness.",
                  icon: Activity,
                },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.step}
                    className="bg-white rounded-card border border-border p-6 shadow-card"
                  >
                    <div className="flex items-center justify-between mb-4">
                      <div className="h-10 w-10 rounded-control bg-navy-50 text-navy flex items-center justify-center">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-bold text-ink-muted tabular-nums">
                        Step {item.step}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-navy">{item.title}</h3>
                    <p className="text-sm text-ink-secondary mt-2 leading-relaxed">{item.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Smart Allocation Explanation */}
        <section id="smart-allocation" className="py-14 lg:py-20 bg-white border-y border-border">
          <div className="ll-container">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 mb-1">
                  Smart Allocation
                </p>
                <h2 className="text-[28px] font-bold text-navy">
                  Transparent unit matching for dispatchers
                </h2>
                <p className="text-sm sm:text-base text-ink-secondary mt-3 leading-relaxed">
                  Rather than hiding decisions behind a black box, LifeLink explains why a unit is
                  recommended so dispatchers can confirm quickly or pick an alternative when local
                  conditions change.
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-navy">
                  {[
                    "No fabricated arrival estimates when no unit is available",
                    "Explicit manual override with recorded audit reason",
                    "Clear separation of pending, assigned, and en route states",
                  ].map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-5 w-5 text-teal shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {allocationFactors.map((factor) => {
                  const Icon = factor.icon
                  return (
                    <div
                      key={factor.title}
                      className="rounded-card border border-border bg-surface-app p-5"
                    >
                      <div className="h-10 w-10 rounded-control bg-white border border-border flex items-center justify-center text-navy mb-3.5">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-bold text-navy">{factor.title}</h3>
                      <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">
                        {factor.description}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Coordination & Role Workspaces */}
        <section id="coordination" className="py-14 lg:py-20">
          <div className="ll-container">
            <div className="max-w-2xl mb-10">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                Role-based workspaces
              </p>
              <h2 className="text-[28px] font-bold text-navy">
                Built for every team in the response chain
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary mt-2">
                Public registration is for patients. Operational staff enter through their authorized
                role workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {workspaces.map((ws) => {
                const Icon = ws.icon
                return (
                  <Link
                    key={ws.title}
                    href={ws.href}
                    className="group bg-white rounded-card border border-border hover:border-navy/40 p-5 shadow-card flex flex-col justify-between transition-all"
                  >
                    <div>
                      <div
                        className={`h-11 w-11 rounded-control border flex items-center justify-center mb-4 ${ws.accent}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-bold text-navy">{ws.title}</h3>
                      <p className="text-sm text-ink-secondary mt-1.5 leading-relaxed">{ws.desc}</p>
                    </div>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy group-hover:text-action">
                      Open workspace
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </Link>
                )
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="bg-navy text-white py-12 lg:py-16">
          <div className="ll-container flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Start with the patient booking and tracking workflow
              </h2>
              <p className="text-sm sm:text-base text-slate-300 mt-2">
                Create a simulated emergency request, then switch to the Dispatcher Console to
                review and assign a crew in real time.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href="/patient?tab=book"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-control bg-action hover:bg-action-hover text-white text-sm font-semibold"
              >
                Request ambulance
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-control bg-white text-navy hover:bg-surface-app text-sm font-semibold"
              >
                Create patient account
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
