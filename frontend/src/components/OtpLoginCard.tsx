"use client";

import { useState } from "react";

type AuthSuccessPayload = {
  access_token: string;
  refresh_token: string;
  role: string;
  phone: string;
};

type OtpLoginCardProps = {
  defaultRole?: "patient" | "driver";
  onSuccess?: (data: AuthSuccessPayload) => void;
};

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8765";

export default function OtpLoginCard({
  defaultRole = "patient",
  onSuccess,
}: OtpLoginCardProps) {
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"patient" | "driver">(defaultRole);
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to send OTP");
      }
      setDemoOtp(data.demo_otp ?? null);
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Invalid OTP");
      }
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      localStorage.setItem("user_role", data.role);
      onSuccess?.(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">Login with OTP</h2>
      <p className="mt-1 text-sm text-slate-500">
        {step === "phone"
          ? "Enter your registered mobile number."
          : `Enter the 6-digit OTP sent to ${phone}.`}
      </p>

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {step === "phone" ? (
        <form onSubmit={handleSendOtp} className="mt-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "patient" | "driver")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="patient">Patient</option>
              <option value="driver">Driver / EMT</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Mobile Number
            </label>
            <input
              type="tel"
              required
              placeholder="9876543210 or +919876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {loading ? "Sending..." : "Send OTP"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="mt-4 space-y-4">
          {demoOtp && (
            <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span>
                Demo OTP: <strong>{demoOtp}</strong>
              </span>
              <button
                type="button"
                onClick={() => setOtp(demoOtp)}
                className="font-medium underline"
              >
                Auto-fill
              </button>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              OTP
            </label>
            <input
              type="text"
              required
              maxLength={6}
              placeholder="Enter 6-digit OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tracking-widest"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setStep("phone");
                setOtp("");
                setDemoOtp(null);
              }}
              className="w-1/3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-2/3 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify & Login"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}