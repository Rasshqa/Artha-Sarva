"use client";

import { useEffect } from "react";
import { ArvaRecoveryView } from "@/components/ui/arva-recovery-view";

export default function RouteError({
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
        event: "ui.route_error_boundary",
        digest: error.digest ?? null,
      }),
    );
  }, [error.digest]);

  return (
    <ArvaRecoveryView
      testId="error-boundary-view"
      arvaState="alert"
      statusLabel="Terjadi Kendala Sementara"
      statusTone="error"
      title="Halaman ini belum bisa dimuat"
      description="Arva tidak dapat menyelesaikan tampilan barusan. Data Buku Besar Anda tetap aman. Silakan coba muat ulang atau kembali ke Dashboard."
      digest={error.digest}
      onRetry={reset}
      primaryHref="/dashboard"
      primaryLabel="Kembali ke Dashboard"
    />
  );
}
