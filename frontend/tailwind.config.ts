import type { Config } from "tailwindcss"

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#101D32",
          50: "#EEF2F7",
          100: "#D5DDE9",
          200: "#ABBBD3",
          600: "#243B5C",
          700: "#1B2E4B",
          800: "#15253E",
          900: "#101D32",
          950: "#0B1424",
        },
        emergency: {
          DEFAULT: "#D93645",
          50: "#FDF2F3",
          100: "#FCE4E6",
          200: "#F7C5CA",
          300: "#F09AA3",
          400: "#E46270",
          500: "#D93645",
          600: "#B92C3A",
          700: "#9B222F",
          800: "#7E1C27",
          900: "#651821",
        },
        action: {
          DEFAULT: "#B92C3A",
          hover: "#9F2430",
        },
        teal: {
          DEFAULT: "#16866B",
          50: "#EDF8F5",
          100: "#D1F0E7",
          200: "#A6DFCE",
          500: "#16866B",
          600: "#13755D",
          700: "#116852",
          800: "#0D5241",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          app: "#F5F7FA",
          muted: "#EEF2F6",
        },
        border: {
          DEFAULT: "#E2E8F0",
          strong: "#CBD5E1",
        },
        ink: {
          DEFAULT: "#101D32",
          secondary: "#475569",
          muted: "#64748B",
        },
        warning: {
          DEFAULT: "#D97706",
          50: "#FFFBEB",
          100: "#FEF3C7",
          200: "#FDE68A",
          700: "#B45309",
          800: "#92400E",
        },
        info: {
          DEFAULT: "#2563EB",
          50: "#EFF6FF",
          100: "#DBEAFE",
          200: "#BFDBFE",
          700: "#1D4ED8",
          800: "#1E40AF",
        },
        primary: {
          50: "#EFF6FF",
          100: "#DBEAFE",
          200: "#BFDBFE",
          300: "#93C5FD",
          400: "#60A5FA",
          500: "#2563EB",
          600: "#101D32",
          700: "#15253E",
          800: "#1B2E4B",
          900: "#0B1424",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16, 29, 50, 0.04), 0 1px 3px rgba(16, 29, 50, 0.06)",
        elevated: "0 4px 12px rgba(16, 29, 50, 0.08), 0 2px 4px rgba(16, 29, 50, 0.04)",
        sheet: "0 -4px 24px rgba(16, 29, 50, 0.12)",
      },
      borderRadius: {
        card: "12px",
        panel: "16px",
        control: "8px",
      },
    },
  },
  plugins: [],
}

export default config
