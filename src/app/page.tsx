"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useEntityWorkspace } from "@/components/entity-context";
import { formatIdr } from "@/lib/format";
import type { AccountCategory } from "@/types/domain";

const CATEGORY_LABELS: Record<AccountCategory, string> = {
  ASET: "Aset",
  LIABILITAS: "Liabilitas",
  EKUITAS: "Ekuitas",
  PENDAPATAN: "Pendapatan",
  BEBAN: "Beban",
};

export default function DashboardPage() {
  const { context, loadingContext } = useEntityWorkspace();

  if (!context) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Memuat konteks Entitas...
      </div>
    );
  }

  const { entity, accounts, periods } = context;
  const activePeriod = periods[0];
  const cashAccounts = accounts.filter((a) => a.isCashOrBank);

  const countByCategory = (Object.keys(CATEGORY_LABELS) as AccountCategory[]).map(
    (category) => ({
      category,
      label: CATEGORY_LABELS[category],
      count: accounts.filter((a) => a.category === category).length,
    }),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Dashboard Entitas
          </p>
          <h1
            data-testid="active-entity-heading"
            className="mt-1 text-2xl font-bold tracking-tight text-slate-900"
          >
            {entity.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {entity.businessType || "Usaha Mikro, Kecil, dan Menengah (UMKM)"}{" "}
            &bull;{" "}
            <span className="font-medium text-slate-800">
              {entity.taxStatus === "PKP"
                ? "Pengusaha Kena Pajak (PKP)"
                : "Non-PKP (PPh Final UMKM 0,5%)"}
            </span>
            {entity.npwp ? ` • NPWP Sintetis: ${entity.npwp}` : ""}
          </p>
        </div>

        {loadingContext && (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            Menyegarkan data Entitas...
          </span>
        )}
      </div>

      {/* KPI Row */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Akun Kas &amp; Bank</span>
            <Wallet className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900" data-testid="dashboard-cash-balance">
            {formatIdr(context.cashBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {cashAccounts.length} akun aktif ({cashAccounts.map((a) => a.code).join(", ")})
          </p>
        </div>

        <Link
          href="/gerbang-persetujuan"
          className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-emerald-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Gerbang Persetujuan</span>
            <ShieldCheck className="h-4 w-4 text-sky-700" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900" data-testid="dashboard-pending-approvals">
            {context.pendingApprovalCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {context.pendingApprovalCount > 0
              ? "Menunggu persetujuan akuntan"
              : "Tidak ada pengajuan tertunda"}
          </p>
        </Link>

        <Link
          href="/rekonsiliasi-anomali"
          className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-amber-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Anomali Terbuka</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p
            className="tabular-nums mt-2 text-2xl font-bold text-slate-900"
            data-testid="dashboard-open-anomalies"
          >
            {context.openAnomalyCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {context.openAnomalyCount > 0
              ? "Perlu tinjauan & tindak lanjut akuntan"
              : "Belum ada risiko terdeteksi"}
          </p>
        </Link>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Periode Akuntansi</span>
            <CalendarClock className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {activePeriod?.label ?? "-"}
          </p>
          <p
            className="mt-1 text-xs font-medium text-emerald-700"
            data-testid="dashboard-period-status"
          >
            Status: {activePeriod?.status === "TERBUKA" ? "Terbuka" : "Tutup Buku"}
          </p>
        </div>
      </section>

      {/* SAK EMKM Daftar Akun Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <BookOpen className="h-4 w-4 text-emerald-700" />
              Ringkasan Daftar Akun SAK EMKM
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Total{" "}
              <strong data-testid="dashboard-account-count" className="tabular-nums">
                {accounts.length}
              </strong>{" "}
              akun aktif khusus untuk {entity.name}.
            </p>
          </div>
          <Link
            href="/jurnal-buku-besar"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Lihat Daftar Akun Lengkap
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-5">
          {countByCategory.map((item) => (
            <div
              key={item.category}
              className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3"
            >
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                {item.count}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
