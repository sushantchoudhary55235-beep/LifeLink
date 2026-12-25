import Link from "next/link"
import { AlertTriangle } from "lucide-react"
import { Logo } from "@/components/ui/Logo"

export default function Footer() {
  return (
    <footer className="bg-navy text-slate-300 border-t border-navy-800">
      <div className="ll-container py-12 lg:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="lg:col-span-2">
            <Logo theme="dark" subtitle="Emergency Coordination" />
            <p className="mt-4 text-sm text-slate-400 leading-relaxed max-w-md">
              Connecting emergencies to timely care. One clear experience for patients,
              dispatch, ambulance crews, and hospital teams.
            </p>
            <div className="mt-5 inline-flex items-start gap-2 rounded-control border border-navy-600 bg-navy-800/80 px-3 py-2 text-xs text-slate-300 max-w-md">
              <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Prototype workspace — all names, addresses, ETAs, and map positions are
                fictional. No live dispatch or emergency service is connected.
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/#how-it-works" className="hover:text-white transition-colors">
                  How it works
                </Link>
              </li>
              <li>
                <Link href="/#smart-allocation" className="hover:text-white transition-colors">
                  Smart allocation
                </Link>
              </li>
              <li>
                <Link href="/patient?tab=book" className="hover:text-white transition-colors">
                  Request ambulance
                </Link>
              </li>
              <li>
                <Link href="/patient?tab=track" className="hover:text-white transition-colors">
                  Track existing request
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Role Workspaces
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/patient" className="hover:text-white transition-colors">
                  Patient portal
                </Link>
              </li>
              <li>
                <Link href="/dispatch" className="hover:text-white transition-colors">
                  Dispatcher console
                </Link>
              </li>
              <li>
                <Link href="/driver" className="hover:text-white transition-colors">
                  Driver / EMT workspace
                </Link>
              </li>
              <li>
                <Link href="/hospital" className="hover:text-white transition-colors">
                  Hospital portal
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-white transition-colors">
                  Super Admin
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-navy-800 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-slate-400">
          <p>&copy; {new Date().getFullYear()} LifeLink. Product-a-thon 2027 prototype.</p>
          <p>Simulated demonstration · Not for real emergency use.</p>
        </div>
      </div>
    </footer>
  )
}
