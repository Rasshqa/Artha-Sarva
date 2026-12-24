"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";
import { ArthaSarvaLogo } from "@/components/ui/artha-sarva-logo";

export default function MasukPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Email atau kata sandi tidak cocok.");
      }
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("artha-sarva:active-entity-id");
        window.location.assign("/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk ke akun.");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FA] px-4 py-10 text-[#1F1F1F]">
      <div className="mx-auto flex w-full max-w-[440px] flex-col gap-6 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link href="/" className="rounded-lg">
            <ArthaSarvaLogo />
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-[22px] font-semibold leading-7 text-[#1F1F1F]">
              Masuk ke Artha Sarva
            </h1>
            <p className="text-[13px] leading-[18px] text-[#444746]">
              Kelola pembukuan Entitas permanen dan Jejak Audit akun Anda.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-email"
              className="text-[12px] font-medium text-[#1F1F1F]"
            >
              Email
            </label>
            <input
              id="login-email"
              data-testid="login-email-input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@usaha.id"
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-password"
              className="text-[12px] font-medium text-[#1F1F1F]"
            >
              Kata Sandi
            </label>
            <input
              id="login-password"
              data-testid="login-password-input"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25"
            />
          </div>

          {error && (
            <p
              role="alert"
              data-testid="login-error"
              className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            data-testid="login-submit-button"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Memproses..." : "Masuk"}</span>
          </button>
        </form>

        <div className="flex flex-col gap-3 border-t border-[#DADCE0] pt-4 text-center text-[13px] text-[#444746]">
          <p>
            Belum punya akun?{" "}
            <Link
              href="/daftar"
              data-testid="login-to-register-link"
              className="font-semibold text-[#0B57D0] hover:underline"
            >
              Daftar sekarang
            </Link>
          </p>
          <Link
            href="/dashboard"
            data-testid="login-to-sandbox-link"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] px-4 text-[13px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4]"
          >
            <span>Lanjut dengan Sesi Sandbox (Tanpa Login)</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}
