"use client";

import { useEffect } from "react";
import "./globals.css";
import { ArvaRecoveryView } from "@/components/ui/arva-recovery-view";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: "error",
        event: "ui.global_error_boundary",
        digest: error.digest ?? null,
      }),
    );
  }, [error.digest]);

  return (
    <html lang="id">
      <body className="min-h-screen bg-[#F8F9FA] font-sans text-[#1F1F1F] antialiased">
        <main className="flex min-h-screen items-center justify-center">
          <ArvaRecoveryView
            testId="global-error-view"
            arvaState="alert"
            statusLabel="Gangguan Sistem"
            statusTone="error"
            title="Artha Sarva perlu dimuat ulang"
            description="Terjadi kendala saat menyiapkan ruang kerja. Data pembukuan Anda tetap tersimpan dengan aman. Muat ulang halaman atau kembali ke Dashboard."
            digest={error.digest}
            onRetry={reset}
            primaryHref="/dashboard"
            primaryLabel="Kembali ke Dashboard"
            usePlainAnchors
          />
        </main>
      </body>
    </html>
  );
}
