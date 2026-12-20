import RegisterForm from "@/components/register"
import type { Metadata } from "next"
import { Suspense } from "react"

export const metadata: Metadata = {
  title: "Create Account | LifeLink",
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="lg:text-center">
          <div className="inline-flex items-center gap-2 bg-primary-100 text-primary-700 text-xs font-semibold px-3 py-1 rounded-full mb-6">
            <span className="w-2 h-2 bg-primary-500 rounded-full" />
            LifeLink Demo
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Create your account</h1>
          <p className="text-slate-600 mb-8">
            Join the LifeLink platform as one of our five roles.
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 md:p-8">
          <Suspense fallback={<div className="animate-pulse h-52 bg-slate-100 rounded-lg" />}>
            <RegisterForm />
          </Suspense>
        </div>

        <p className="mt-6 text-xs text-center text-slate-500">
          LifeLink is a prototype for demonstration purposes only. All data is
          simulated. Not for real emergency use.
        </p>
      </div>
    </div>
  )
}
