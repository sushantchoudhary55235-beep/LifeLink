import { Check, Circle, XCircle } from "lucide-react"
import { JOURNEY_STAGES, type DemoJourneyStage } from "@/lib/mock-data"

export function JourneyTimeline({
  currentStage,
  compact = false,
  timestamps,
  completedStages,
}: {
  currentStage: DemoJourneyStage
  compact?: boolean
  timestamps?: Record<string, string>
  completedStages?: string[]
}) {
  if (currentStage === "cancelled") {
    return (
      <div className="flex items-center gap-3 rounded-card border border-emergency-200 bg-emergency-50 p-3.5">
        <XCircle className="h-5 w-5 text-action shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-navy">Request cancelled</p>
          <p className="text-xs text-ink-secondary">
            The dispatcher stopped looking for a crew for this request.
          </p>
        </div>
      </div>
    )
  }

  const activeIdx = JOURNEY_STAGES.findIndex((s) => s.key === currentStage)
  const list = compact
    ? [
        { num: "01", label: "Request received", done: activeIdx >= 0, active: activeIdx === 0 || activeIdx === 1 },
        { num: "02", label: "Ambulance assigned", done: activeIdx >= 2, active: activeIdx === 2 || activeIdx === 3 },
        { num: "03", label: "Ambulance en route", done: activeIdx >= 4, active: activeIdx >= 4 && activeIdx < 9 },
        { num: "04", label: "Hospital handover", done: activeIdx >= 9, active: activeIdx === 9 },
      ]
    : null

  if (compact && list) {
    return (
      <ol className="space-y-3" aria-label="Journey progress summary">
        {list.map((item, i) => (
          <li key={item.num} className="flex items-center gap-3">
            <span
              className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                item.done && !item.active
                  ? "bg-teal text-white"
                  : item.active
                    ? "bg-info text-white"
                    : "bg-slate-100 text-ink-muted border border-border"
              }`}
            >
              {item.done && !item.active ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                i + 1
              )}
            </span>
            <span
              className={`text-sm ${
                item.active
                  ? "font-semibold text-navy"
                  : item.done
                    ? "font-medium text-teal-700"
                    : "text-ink-muted"
              }`}
            >
              {item.label}
            </span>
            {item.active && (
              <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-info-700 bg-info-50 px-2 py-0.5 rounded-full">
                Current
              </span>
            )}
          </li>
        ))}
      </ol>
    )
  }

  return (
    <ol className="relative space-y-0" aria-label="Detailed ambulance journey progress">
      {JOURNEY_STAGES.map((step, index) => {
        const isDone = completedStages
          ? completedStages.includes(step.key)
          : index < activeIdx || (currentStage === "handover_completed" && index === activeIdx)
        const isCurrent = index === activeIdx && currentStage !== "handover_completed"
        const isLast = index === JOURNEY_STAGES.length - 1
        const stepNum = String(index + 1).padStart(2, "0")
        const ts = timestamps?.[step.key]

        return (
          <li key={step.key} className="relative flex gap-3.5 pb-4 last:pb-0">
            {!isLast && (
              <span
                className={`absolute left-[11px] top-6 bottom-0 w-0.5 ${
                  isDone ? "bg-teal" : "bg-border"
                }`}
                aria-hidden="true"
              />
            )}
            <span
              className={`relative z-10 h-6 w-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                isDone
                  ? "bg-teal text-white"
                  : isCurrent
                    ? "bg-info text-white ring-4 ring-info-100"
                    : "bg-white border border-border-strong text-ink-muted"
              }`}
            >
              {isDone ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : isCurrent ? (
                <Circle className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              ) : (
                <span className="text-[10px] font-semibold tabular-nums">{stepNum}</span>
              )}
            </span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-sm ${
                    isCurrent
                      ? "font-bold text-navy"
                      : isDone
                        ? "font-medium text-navy"
                        : "text-ink-muted"
                  }`}
                >
                  <span className="tabular-nums text-xs mr-1.5 opacity-70">{stepNum}</span>
                  {step.label}
                </p>
                {isCurrent ? (
                  <span className="text-[11px] font-semibold text-info-700 bg-info-50 border border-info-200 px-2 py-0.5 rounded-full shrink-0">
                    In progress
                  </span>
                ) : ts ? (
                  <span className="text-xs text-ink-muted tabular-nums shrink-0">{ts}</span>
                ) : null}
              </div>
              <p className="text-xs text-ink-secondary mt-0.5">{step.description}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
