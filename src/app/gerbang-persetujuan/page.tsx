"use client";

import { ShieldCheck } from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";

export default function GerbangPersetujuanPage() {
  const { context } = useEntityWorkspace();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Human-in-the-Loop (ADR-0001)
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Gerbang Persetujuan
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Antrean persetujuan akuntan untuk{" "}
          <strong className="text-slate-900">{context?.entity.name}</strong>.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <ShieldCheck className="h-5 w-5 text-emerald-700" />
          Tidak Ada Pengajuan Tertunda
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Posting Draf Jurnal ke Buku Besar, pembuatan Jurnal Koreksi, Tutup
          Buku Periode Akuntansi, dan finalisasi Ringkasan Pajak diblokir oleh
          backend sampai disetujui secara eksplisit di sini.
        </p>
      </section>
    </div>
  );
}
