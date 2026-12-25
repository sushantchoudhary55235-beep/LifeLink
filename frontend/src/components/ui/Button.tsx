"use client"

import { forwardRef, type ButtonHTMLAttributes } from "react"
import { Loader2 } from "lucide-react"

export type ButtonVariant =
  | "primary"
  | "emergency"
  | "secondary"
  | "ghost"
  | "teal"
  | "danger-outline"

export type ButtonSize = "sm" | "md" | "lg"

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  fullWidth?: boolean
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-navy text-white hover:bg-navy-800 active:bg-navy-950 disabled:bg-slate-200 disabled:text-slate-500",
  emergency:
    "bg-action text-white hover:bg-action-hover active:bg-emergency-800 shadow-sm disabled:bg-slate-200 disabled:text-slate-500",
  secondary:
    "bg-white text-navy border border-border-strong hover:bg-surface-app active:bg-slate-100 disabled:bg-slate-50 disabled:text-slate-400",
  ghost:
    "bg-transparent text-navy hover:bg-slate-100 active:bg-slate-200 disabled:text-slate-400",
  teal:
    "bg-teal text-white hover:bg-teal-600 active:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-500",
  "danger-outline":
    "bg-white text-action border border-emergency-200 hover:bg-emergency-50 disabled:text-slate-400 disabled:border-slate-200",
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-[40px] px-3.5 text-sm rounded-control gap-1.5",
  md: "min-h-[44px] px-4 text-sm rounded-control gap-2",
  lg: "min-h-[48px] px-6 text-sm sm:text-[15px] rounded-control gap-2",
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      fullWidth = false,
      disabled,
      className = "",
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={`inline-flex items-center justify-center font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${fullWidth ? "w-full" : ""} ${className}`}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    )
  }
)

Button.displayName = "Button"
