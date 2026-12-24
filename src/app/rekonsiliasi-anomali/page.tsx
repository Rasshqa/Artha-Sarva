"use client";

import { AlertTriangle, Landmark } from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";

export default function RekonsiliasiAnomaliPage() {
  const { context } = useEntityWorkspace();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Kontrol &amp; Pencocokan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Rekonsiliasi &amp; Anomali
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Rekonsiliasi Bank dan deteksi 5 kelas Anomali untuk{" "}
          <strong className="text-slate-900">{context?.entity.name}</strong>.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Landmark className="h-4 w-4 text-emerald-700" />
            Rekonsiliasi Bank (Mutasi Bank)
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Belum ada Mutasi Bank yang diimpor untuk Entitas ini.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Daftar Anomali Terdeteksi
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Tidak ada Anomali terbuka pada Periode Akuntansi{" "}
            <strong>{context?.periods[0]?.label ?? "-"}</strong>.
          </p>
        </section>
      </div>
    </div>
  );
}
