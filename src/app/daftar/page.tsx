"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, UserPlus } from "lucide-react";
import { ArthaSarvaLogo } from "@/components/ui/artha-sarva-logo";
import type { UserRole } from "@/types/domain";

export default function DaftarPage() {
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("PEMILIK_UMKM");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, role, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mendaftarkan akun baru.");
      }
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("artha-sarva:active-entity-id");
        window.location.assign("/dashboard");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mendaftarkan akun baru.",
      );
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FA] px-4 py-10 text-[#1F1F1F]">
      <div className="mx-auto flex w-full max-w-[460px] flex-col gap-6 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link href="/" className="rounded-lg">
            <ArthaSarvaLogo />
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-[22px] font-semibold leading-7 text-[#1F1F1F]">
              Daftar Akun Artha Sarva
            </h1>
            <p className="text-[13px] leading-[18px] text-[#444746]">
              Nama dan peran Anda akan tercatat pada setiap Draf Jurnal,
              Gerbang Persetujuan, dan Jejak Audit.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-fullname"
              className="text-[12px] font-medium text-[#1F1F1F]"
            >
              Nama Lengkap
            </label>
            <input
              id="register-fullname"
              data-testid="register-fullname-input"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Siti Rahmawati"
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-role"
              className="text-[12px] font-medium text-[#1F1F1F]"
            >
              Peran
            </label>
            <div className="relative flex items-center">
              <select
                id="register-role"
                data-testid="register-role-select"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="min-h-[48px] w-full cursor-pointer appearance-none rounded-lg border border-[#747775] bg-[#FFFFFF] py-2.5 pr-9 pl-3 text-[14px] text-[#1F1F1F] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25"
              >
                <option value="PEMILIK_UMKM">Pemilik UMKM</option>
                <option value="AKUNTAN_KJA">Akuntan KJA</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="register-email"
              className="text-[12px] font-medium text-[#1F1F1F]"
            >
              Email
            </label>
            <input
              id="register-email"
              data-testid="register-email-input"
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
              htmlFor="register-password"
              className="text-[12px] font-medium text-[#1F1F1F]"
            >
              Kata Sandi (minimal 8 karakter)
            </label>
            <input
              id="register-password"
              data-testid="register-password-input"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="min-h-[48px] w-full rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-[14px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25"
            />
          </div>

          {error && (
            <p
              role="alert"
              data-testid="register-error"
              className="rounded-xl bg-[#FCE8E6] px-3 py-2 text-[13px] font-medium text-[#B3261E]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            data-testid="register-submit-button"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0] disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Mendaftarkan..." : "Buat Akun"}</span>
          </button>
        </form>

        <div className="flex flex-col gap-3 border-t border-[#DADCE0] pt-4 text-center text-[13px] text-[#444746]">
          <p>
            Sudah punya akun?{" "}
            <Link
              href="/masuk"
              data-testid="register-to-login-link"
              className="font-semibold text-[#0B57D0] hover:underline"
            >
              Masuk di sini
            </Link>
          </p>
          <Link
            href="/dashboard"
            data-testid="register-to-sandbox-link"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] px-4 text-[13px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4]"
          >
            <span>Coba Sesi Sandbox (Tanpa Login)</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}
