import Link from "next/link"

interface LogoProps {
  theme?: "light" | "dark"
  subtitle?: string
  href?: string
  compact?: boolean
}

export function Logo({
  theme = "light",
  subtitle,
  href = "/",
  compact = false,
}: LogoProps) {
  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className="w-9 h-9 rounded-control bg-emergency flex items-center justify-center shrink-0 shadow-sm"
        aria-hidden="true"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 5v14M5 12h14"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span
            className={`text-[18px] font-bold tracking-tight ${
              theme === "dark" ? "text-white" : "text-navy"
            }`}
          >
            LifeLink
          </span>
          {subtitle && (
            <span
              className={`text-[11px] font-medium tracking-wide uppercase ${
                theme === "dark" ? "text-slate-400" : "text-ink-muted"
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  )

  if (!href) return content
  return (
    <Link href={href} className="inline-flex items-center rounded-control">
      {content}
    </Link>
  )
}
