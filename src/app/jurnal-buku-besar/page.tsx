"use client";

import { useState } from "react";
import { BookOpen, CalendarClock } from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
import type { AccountCategory } from "@/types/domain";

const CATEGORY_TABS: Array<{ key: "ALL" | AccountCategory; label: string }> = [
  { key: "ALL", label: "Semua" },
  { key: "ASET", label: "Aset" },
  { key: "LIABILITAS", label: "Liabilitas" },
  { key: "EKUITAS", label: "Ekuitas" },
  { key: "PENDAPATAN", label: "Pendapatan" },
  { key: "BEBAN", label: "Beban" },
];

export default function JurnalBukuBesarPage() {
  const { context } = useEntityWorkspace();
  const [selectedCategory, setSelectedCategory] = useState<
    "ALL" | AccountCategory
  >("ALL");

  if (!context) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Memuat Daftar Akun &amp; Buku Besar...
      </div>
    );
  }

  const { entity, accounts, periods } = context;
  const filteredAccounts =
    selectedCategory === "ALL"
      ? accounts
      : accounts.filter((a) => a.category === selectedCategory);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Buku Besar &amp; Struktur Akun
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Jurnal &amp; Buku Besar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Daftar Akun SAK EMKM dan Periode Akuntansi untuk{" "}
            <strong className="text-slate-900">{entity.name}</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs">
          <CalendarClock className="h-4 w-4 text-emerald-700" />
          <span className="text-slate-500">Periode Aktif:</span>
          <strong className="text-slate-900">{periods[0]?.label ?? "-"}</strong>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
            {periods[0]?.status === "TERBUKA" ? "Terbuka" : "Tutup Buku"}
          </span>
        </div>
      </div>

      {/* Daftar Akun SAK EMKM */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">
              Daftar Akun SAK EMKM ({filteredAccounts.length})
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedCategory(tab.key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedCategory === tab.key
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table
            data-testid="coa-table"
            className="w-full border-collapse text-left text-sm"
          >
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3">Kode</th>
                <th className="px-6 py-3">Nama Akun</th>
                <th className="px-6 py-3">Kategori</th>
                <th className="px-6 py-3">Saldo Normal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAccounts.map((acc) => (
                <tr key={acc.id} className="hover:bg-slate-50/70">
                  <td className="tabular-nums px-6 py-3 font-mono text-xs font-semibold text-slate-900">
                    {acc.code}
                  </td>
                  <td className="px-6 py-3 font-medium text-slate-900">
                    {acc.name}
                    {acc.isCashOrBank && (
                      <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Kas/Bank
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3 text-xs text-slate-600">
                    {acc.category}
                  </td>
                  <td className="px-6 py-3 text-xs text-slate-600">
                    {acc.normalBalance === "DEBIT" ? "Debit" : "Kredit"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
