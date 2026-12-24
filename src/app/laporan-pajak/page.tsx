"use client";

import { FileBarChart2, History, Scale } from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";

export default function LaporanPajakPage() {
  const { context } = useEntityWorkspace();
  const entity = context?.entity;
  const isPkp = entity?.taxStatus === "PKP";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Pelaporan SAK EMKM &amp; Kepatuhan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Laporan &amp; Pajak + Jejak Audit
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Entitas aktif: <strong className="text-slate-900">{entity?.name}</strong>{" "}
          &bull; Periode Akuntansi:{" "}
          <strong className="text-slate-900">
            {context?.periods[0]?.label ?? "-"}
          </strong>
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FileBarChart2 className="h-4 w-4 text-emerald-700" />
            Laporan Keuangan (SAK EMKM)
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Laporan Laba Rugi dan Laporan Posisi Keuangan (Neraca) dihitung
            secara deterministik dari Buku Besar (Jurnal Terposting).
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Scale className="h-4 w-4 text-emerald-700" />
            Ringkasan Pajak ({isPkp ? "PKP" : "Non-PKP"})
          </div>
          <p className="mt-2 text-sm text-slate-600" data-testid="tax-regime-summary">
            {isPkp
              ? "Rezim PKP: Ringkasan PPN Masukan & PPN Keluaran berdasarkan UU HPP dan PMK PPN."
              : "Rezim Non-PKP: Perhitungan PPh Final UMKM 0,5% berdasarkan PP 55/2022."}
          </p>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <History className="h-4 w-4 text-slate-700" />
          Jejak Audit
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Log kronologis yang tidak dapat diubah untuk setiap pemanggilan alat
          Agen Pembukuan dan keputusan Gerbang Persetujuan pada{" "}
          <strong>{entity?.name}</strong>.
        </p>
      </section>
    </div>
  );
}
