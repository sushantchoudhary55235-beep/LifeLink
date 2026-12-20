import Navbar from "@/components/navbar"
import Footer from "@/components/footer"

import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "LifeLink | Intelligent Emergency Response Platform",
}

const stats = [
  { value: "< 8 min", label: "Target response time" },
  { value: "24/7", label: "Dispatch coverage" },
  { value: "AI triage", label: "Priority scoring" },
  { value: "Real-time", label: "Multi-stakeholder coordination" },
]

const steps = [
  {
    number: "01",
    title: "Emergency Reported",
    description:
      "Citizen or first responder submits a request with location, symptoms, and urgency.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M12 22s-8-4.5-8-11.8A8 8 0 0 1 12 2a8 8 0 0 1 8 8.2c0 7.3-8 11.8-8 11.8z" />
        <path d="M12 8v4M12 16v.01" />
      </svg>
    ),
  },
  {
    number: "02",
    title: "AI Triage & Dispatch",
    description:
      "System scores urgency, finds the nearest suitable ambulance, and recommends the best hospital.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
  },
  {
    number: "03",
    title: "Ambulance Deployed",
    description:
      "Crew receives assignment, ETA, and patient summary. Dispatcher tracks in real time.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M5 17h14v-5H5v5Z" />
        <path d="M5 9h14M5 12h14" />
        <path d="M16 17v2a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-2" />
      </svg>
    ),
  },
  {
    number: "04",
    title: "Hospital Ready",
    description:
      "Hospital receives alert, confirms bed readiness, and prepares for patient arrival.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M9 22V12h6v10" />
      </svg>
    ),
  },
]

const features = [
  {
    title: "AI-Powered Triage",
    description:
      "Triage scoring analyzes symptoms, vitals, and history to prioritize cases and recommend care level.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M12 2a10 10 0 1 0 10 10H12V2z" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
  },
  {
    title: "Smart Ambulance Dispatch",
    description:
      "Finds the nearest available unit with the right capabilities and crew for each case.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M5 17h14v-5H5v5Z" />
        <path d="M5 9h14M5 12h14" />
        <circle cx="7" cy="17" r="1.5" />
        <circle cx="17" cy="17" r="1.5" />
      </svg>
    ),
  },
  {
    title: "Hospital Capacity Matching",
    description:
      "Matches patients to hospitals with the right trauma level, specialty, and available beds.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M9 22V12h6v10" />
        <path d="M7.5 9h9" />
      </svg>
    ),
  },
  {
    title: "Real-Time Tracking",
    description:
      "Dispatcher dashboard shows live ambulance locations, status, ETA, and hospital readiness.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20M12 2a15 15 0 0 1 4 8" />
      </svg>
    ),
  },
  {
    title: "Multi-Channel Alerts",
    description:
      "Push, SMS, email, and in-app notifications keep every team member informed and synchronized.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    ),
  },
  {
    title: "Audit & Compliance",
    description:
      "Immutable audit trail and role-based access support HIPAA/GDPR design targets.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M12 22s8-4.5 8-10a8 8 0 0 0-16 0c0 5.5 8 10 8 10z" />
        <path d="M12 8v4M12 16v.01" />
      </svg>
    ),
  },
]

const roleCards = [
  {
    role: "Patient",
    href: "/login?role=patient",
    description:
      "Request emergency help or non-urgent transport. Track your ambulance and receive status updates.",
    color: "bg-emergency-500",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M20 21v-2a6 6 0 0 0-6-6H8a6 6 0 0 0-6 6v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    role: "Driver / EMT",
    href: "/login?role=driver",
    description:
      "Receive dispatch assignments, view patient briefs, navigate to scene, and complete handovers.",
    color: "bg-primary-500",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M5 17h14v-5H5v5Z" />
        <path d="M5 9h14M5 12h14" />
        <path d="M16 17v2a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-2" />
      </svg>
    ),
  },
  {
    role: "Hospital Staff",
    href: "/login?role=hospital",
    description:
      "Manage bed capacity, acknowledge incoming patients, and complete handovers with EMT crews.",
    color: "bg-emergency-500",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M9 22V12h6v10" />
      </svg>
    ),
  },
  {
    role: "Dispatcher",
    href: "/login?role=dispatcher",
    description:
      "Command center: view live map, triage requests, assign ambulances, and coordinate hospital handoffs.",
    color: "bg-primary-600",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    ),
  },
  {
    role: "Super Admin",
    href: "/login?role=admin",
    description:
      "Manage users, hospitals, ambulance fleet, system configuration, and audit logs.",
    color: "bg-slate-700",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M12 22s8-4.5 8-10a8 8 0 0 0-16 0c0 5.5 8 10 8 10z" />
        <path d="M12 8v4M12 16v.01" />
      </svg>
    ),
  },
]

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />

      <main>
        {/* Hero */}
        <section className="relative pt-24 pb-20 md:pt-32 md:pb-28 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-primary-50/40 to-transparent pointer-events-none" />
          <div className="absolute top-20 right-0 w-96 h-96 bg-primary-200/30 rounded-full blur-3xl" />
          <div className="absolute bottom-10 left-0 w-72 h-72 bg-emergency-200/30 rounded-full blur-3xl" />

          <div className="container relative">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-1.5 bg-emergency-100 text-emergency-700 text-xs font-semibold px-3 py-1 rounded-full mb-6">
                <span className="w-2 h-2 bg-emergency-500 rounded-full animate-pulse" />
                Demo Prototype — Product-a-thon 2027
              </div>

              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-slate-900 leading-[1.1] mb-6">
                Emergency response,
                <br />
                <span className="text-primary-600">intelligently coordinated.</span>
              </h1>

              <p className="text-lg md:text-xl text-slate-600 mb-8 leading-relaxed">
                LifeLink connects patients, ambulances, hospitals, and dispatchers in
                real time. AI triage, smart dispatch, and live hospital capacity tracking
                work together to reduce response times and save lives.
              </p>

              <div className="flex flex-wrap gap-4 mb-12">
                <a
                  href="/login"
                  className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-6 py-3 rounded-lg transition-colors shadow-lg shadow-primary-500/25"
                >
                  Launch Platform
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </a>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 text-slate-700 font-medium px-6 py-3 rounded-lg border border-slate-200 transition-colors shadow-sm"
                >
                  See How It Works
                </a>
              </div>

              <div className="flex flex-wrap gap-8 md:gap-12">
                {stats.map((stat) => (
                  <div key={stat.label}>
                    <div className="text-3xl md:text-4xl font-bold text-slate-900">
                      {stat.value}
                    </div>
                    <div className="text-sm text-slate-500 mt-1">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Hero visual placeholder */}
          <div className="mt-16 relative">
            <div className="bg-white rounded-2xl shadow-xl shadow-slate-200/60 border border-slate-200/60 p-4">
              <div className="bg-slate-800 rounded-xl h-72 flex items-center justify-center">
                <div className="text-center text-slate-500">
                  <svg
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1"
                    className="mx-auto mb-3 text-slate-600"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M2 12h20M12 2a15 15 0 0 1 4 8" />
                  </svg>
                  <p className="text-sm">Live dispatch map — simulated view</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                {[
                  { label: "Active", value: "4", color: "bg-emergency-500" },
                  { label: "En Route", value: "2", color: "bg-primary-500" },
                  { label: "Available", value: "6", color: "bg-slate-400" },
                ].map((item) => (
                  <div key={item.label} className="bg-slate-50 rounded-lg p-3">
                    <div className={`w-2 h-2 rounded-full ${item.color} mb-2`} />
                    <div className="text-lg font-bold text-slate-900">{item.value}</div>
                    <div className="text-xs text-slate-500">{item.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Platform Overview */}
        <section id="platform" className="py-20 bg-white">
          <div className="container">
            <div className="text-center mb-14">
              <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
                The LifeLink Platform
              </h2>
              <p className="text-lg text-slate-600 max-w-2xl mx-auto">
                One platform. Four stakeholders. Real-time coordination from call to
                handover.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  title: "Request Intake",
                  description:
                    "Secure, mobile-friendly request submission with location, symptoms, and priority capture.",
                  color: "bg-emergency-500",
                  icon: (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                      <path d="M20 21v-2a6 6 0 0 0-6-6H8a6 6 0 0 0-6 6v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  ),
                },
                {
                  title: "Dispatch Engine",
                  description:
                    "AI-assisted matching of requests to ambulances and hospitals based on distance, capability, and availability.",
                  color: "bg-primary-500",
                  icon: (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 6v6l4 2" />
                    </svg>
                  ),
                },
                {
                  title: "Fleet & Crew",
                  description:
                    "Live ambulance locations, status, crew assignments, and capability tracking across the fleet.",
                  color: "bg-primary-600",
                  icon: (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                      <path d="M5 17h14v-5H5v5Z" />
                      <path d="M5 9h14M5 12h14" />
                    </svg>
                  ),
                },
                {
                  title: "Hospital Integration",
                  description:
                    "Bed capacity by ward, trauma level, specialties, and pre-arrival patient readiness tracking.",
                  color: "bg-emergency-500",
                  icon: (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                      <path d="M9 22V12h6v10" />
                    </svg>
                  ),
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="group bg-slate-50 rounded-xl p-6 border border-slate-200 hover:border-primary-300 hover:bg-white transition-all"
                >
                  <div className={`w-12 h-12 rounded-lg ${item.color} flex items-center justify-center mb-4 text-white`}>
                    {item.icon}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-2 group-hover:text-primary-600 transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-20">
          <div className="container">
            <div className="text-center mb-14">
              <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
                How It Works
              </h2>
              <p className="text-lg text-slate-600 max-w-2xl mx-auto">
                From the moment a request comes in to the final hospital handover — every
                step is coordinated in real time.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {steps.map((step) => (
                <div
                  key={step.number}
                  className="relative pl-12"
                >
                  <div className="absolute left-0 top-0 w-12 h-12 rounded-xl bg-primary-100 flex items-center justify-center text-primary-600 group-hover:bg-primary-200 transition-colors">
                    {step.icon}
                  </div>
                  <div className="text-primary-600 text-sm font-semibold mb-2">
                    {step.number}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="py-20 bg-white">
          <div className="container">
            <div className="text-center mb-14">
              <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
                Platform Features
              </h2>
              <p className="text-lg text-slate-600 max-w-2xl mx-auto">
                Built for speed, safety, and compliance. Each feature serves the people
                at the center of every emergency.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {features.map((feature) => (
                <div
                  key={feature.title}
                  className="flex gap-4 p-5 bg-slate-50 rounded-xl border border-slate-200 hover:border-primary-200 transition-colors"
                >
                  <div className="w-11 h-11 rounded-lg bg-primary-100 flex items-center justify-center text-primary-600 shrink-0">
                    {feature.icon}
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 mb-1">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Role-Based Entry Points */}
        <section id="roles" className="py-20">
          <div className="container">
            <div className="text-center mb-14">
              <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
                Built for Every Role
              </h2>
              <p className="text-lg text-slate-600 max-w-2xl mx-auto">
                Each team member gets a focused experience — from citizen request to
                dispatcher command center.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {roleCards.map((role) => (
                <a
                  key={role.role}
                  href={role.href}
                  className="group block p-6 bg-white rounded-xl border border-slate-200 hover:border-primary-300 hover:shadow-lg hover:shadow-primary-100/40 transition-all"
                >
                  <div className={`w-14 h-14 rounded-xl ${role.color} flex items-center justify-center mb-4 text-white group-hover:scale-110 transition-transform`}>
                    {role.icon}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-2 group-hover:text-primary-600 transition-colors">
                    {role.role}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed mb-4">
                    {role.description}
                  </p>
                  <span className="text-sm font-medium text-primary-600 group-hover:text-primary-700 transition-colors flex items-center gap-1">
                    Sign in as {role.role}
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* CTA Banner */}
        <section className="py-20 bg-primary-600">
          <div className="container text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              Ready to see the platform in action?
            </h2>
            <p className="text-lg text-primary-100 max-w-xl mx-auto mb-8">
              Sign in with a demo role to explore the dispatcher dashboard, ambulance
              tracking, and hospital coordination flows.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <a
                href="/login"
                className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 text-primary-700 font-medium px-6 py-3 rounded-lg transition-colors shadow-lg"
              >
                Sign In
              </a>
              <a
                href="/register"
                className="inline-flex items-center gap-2 bg-primary-700 hover:bg-primary-800 text-white font-medium px-6 py-3 rounded-lg transition-colors border border-primary-500/30"
              >
                Create Account
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
