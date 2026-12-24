"use client";

import { FileUp, Sparkles } from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";

export default function DokumenAgenPage() {
  const { context } = useEntityWorkspace();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Dokumen &amp; Agen Pembukuan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Dokumen Sumber &amp; Agen Pembukuan
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Entitas aktif:{" "}
          <strong className="text-slate-900">{context?.entity.name}</strong>{" "}
          ({context?.entity.taxStatus === "PKP" ? "PKP" : "Non-PKP"})
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FileUp className="h-4 w-4 text-emerald-700" />
            Unggah Dokumen Sumber &amp; Sample Kit
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Nota belanja, faktur pemasok, bukti transfer WhatsApp, serta mutasi
            bank CSV/XLSX untuk <strong>{context?.entity.name}</strong> akan
            diproses secara terisolasi per Entitas.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-emerald-700" />
            Agen Pembukuan (Live Execution Trace)
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Agen Pembukuan dapat mengekstrak Dokumen Sumber, memeriksa duplikat,
            dan menyusun Draf Jurnal otomatis, namun setiap posting ke Buku
            Besar wajib melalui Gerbang Persetujuan manusia.
          </p>
        </section>
      </div>
    </div>
  );
}
