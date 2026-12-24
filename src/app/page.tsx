import Link from "next/link";
import { ArrowRight, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { ArthaSarvaLogo } from "@/components/ui/artha-sarva-logo";

export default function LandingPlaceholderPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FA] px-4 py-12 text-[#1F1F1F]">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-8 text-center shadow-sm sm:p-10">
        <ArthaSarvaLogo />

        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0FE] px-3 py-1 text-[12px] font-medium text-[#0B57D0]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>SAK EMKM &bull; Dual-Mode Auth &amp; Sesi Sandbox</span>
        </div>

        <h1 className="font-headline text-[28px] font-semibold leading-tight tracking-[-0.3px] text-[#1F1F1F] sm:text-[34px]">
          Pembukuan Agen AI dengan Kendali Penuh Manusia
        </h1>

        <p className="max-w-xl text-[15px] leading-6 text-[#444746]">
          Coba langsung <strong>Sesi Sandbox</strong> terisolasi tanpa login,
          atau masuk dengan akun produksi untuk mengelola pembukuan UMKM &amp;
          KJA secara permanen dengan <strong>Gerbang Persetujuan</strong> dan{" "}
          <strong>Jejak Audit</strong>.
        </p>

        <div className="flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
          <Link
            href="/dashboard"
            data-testid="landing-sandbox-cta"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-6 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0]"
          >
            <span>Coba Sesi Sandbox</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href="/masuk"
            data-testid="landing-login-cta"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Masuk</span>
          </Link>

          <Link
            href="/daftar"
            data-testid="landing-register-cta"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#0B57D0] transition-colors hover:bg-[#E8F0FE]/60"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Daftar</span>
          </Link>
        </div>

        <p className="text-[12px] leading-5 text-[#5F6368]">
          Seluruh data pada Sesi Sandbox bersifat 100% sintetis/fiktif dan
          terisolasi per pengunjung (kedaluwarsa otomatis setelah 24 jam tidak
          aktif).
        </p>
      </div>
    </main>
  );
}
