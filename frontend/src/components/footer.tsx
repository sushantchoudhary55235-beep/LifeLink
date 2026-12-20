import Link from "next/link"

const footerLinks = {
  Platform: [
    { href: "#platform", label: "Overview" },
    { href: "#how-it-works", label: "How It Works" },
    { href: "#features", label: "Features" },
  ],
  Roles: [
    { href: "/login?role=patient", label: "Patient" },
    { href: "/login?role=driver", label: "Driver" },
    { href: "/login?role=hospital", label: "Hospital" },
    { href: "/login?role=dispatcher", label: "Dispatcher" },
    { href: "/login?role=admin", label: "Super Admin" },
  ],
  Legal: [
    { href: "#", label: "Privacy Policy" },
    { href: "#", label: "Terms of Service" },
    { href: "#", label: "Demo Disclaimer" },
  ],
}

const socialLinks = [
  {
    href: "#",
    label: "Twitter",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M18.244 2.25h3.852a2.25 2.25 0 0 1 2.25 2.25v17.25a2.25 2.25 0 0 1-2.25 2.25h-3.852a2.25 2.25 0 0 1-2.25-2.25V2.25a2.25 2.25 0 0 1 2.25-2.25ZM8.25 12h8.25a2.25 2.25 0 0 1 2.25 2.25V21h-9v-8.75a2.25 2.25 0 0 1 2.25-2.25Z" />
      </svg>
    ),
  },
  {
    href: "#",
    label: "GitHub",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.803a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.314 1.196.103 2.296.098 2.651.641.7 1.029 1.595 1.029 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.273-.012 2.397-.012 2.751 0 .267.18.578.688.48C7.835 20.192 6.291 18.496 6.291 18.496a3.744 3.744 0 0 1-.3-.77 3.747 3.747 0 0 1-.098-1.676c0-.254.05-.5.15-.75.09-.2.22-.415.366-.573Z" />
      </svg>
    ),
  },
]

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-400 mt-24">
      <div className="container py-16">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-12">
          <div className="md:col-span-2">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="white"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <circle cx="12" cy="12" r="5" fill="#ef4444" stroke="none" />
                  <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
                </svg>
              </div>
              <span className="font-semibold text-lg text-white">LifeLink</span>
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              Intelligent emergency response platform that connects patients,
              ambulances, hospitals, and dispatchers in real-time.
            </p>
            <div className="mt-6 flex gap-4">
              {socialLinks.map((social) => (
                <Link
                  key={social.label}
                  href={social.href}
                  className="text-slate-500 hover:text-primary-400 transition-colors"
                  aria-label={social.label}
                >
                  {social.icon}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-white font-semibold text-sm mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm">
              {footerLinks.Platform.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-slate-500 hover:text-primary-400 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-white font-semibold text-sm mb-4">
              For Teams
            </h3>
            <ul className="space-y-2.5 text-sm">
              {footerLinks.Roles.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-slate-500 hover:text-primary-400 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-white font-semibold text-sm mb-4">
              Legal
            </h3>
            <ul className="space-y-2.5 text-sm">
              {footerLinks.Legal.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-slate-500 hover:text-primary-400 transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-slate-600">
          <p>
            &copy; {new Date().getFullYear()} LifeLink. All rights reserved.
            Demo prototype only.
          </p>
          <p className="flex items-center gap-1.5">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="text-emergency-400"
            >
              <circle cx="12" cy="12" r="10" fill="#fef2f2" stroke="none" />
              <path d="M12 8v4M12 16v.01" />
            </svg>
            Not for real emergency use.
          </p>
        </div>
      </div>
    </footer>
  )
}
