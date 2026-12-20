import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })

export const metadata: Metadata = {
  title: "LifeLink | Intelligent Emergency Response Platform",
  description:
    "LifeLink connects patients, ambulances, hospitals, and dispatchers in real-time to reduce response times and save lives through AI-powered coordination.",
  icons: {
    icon: [
      {
        url: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='20' fill='%232563eb'/><path d='M50 20 L50 80 M20 50 L80 50' stroke='white' stroke-width='10' stroke-linecap='round'/><circle cx='50' cy='50' r='15' fill='%23ef4444'/></svg>",
        type: "image/svg+xml",
      },
    ],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.variable}>{children}</body>
    </html>
  )
}
