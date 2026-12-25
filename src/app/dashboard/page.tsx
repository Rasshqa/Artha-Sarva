"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronRight,
  FileBarChart2,
  FileCheck2,
  Plus,
  ShieldCheck,
  Upload,
  Wallet,
} from "lucide-react";
import { CreateEntityModal } from "@/components/create-entity-modal";
import { useEntityWorkspace } from "@/components/entity-context";
import {
  AnimatedCounter,
  AnimatedRupiah,
  DashboardSkeleton,
  MotionFadeIn,
  StaggerContainer,
  StaggerItem,
} from "@/components/motion";
import type { AccountCategory } from "@/types/domain";

const CATEGORY_LABELS: Record<AccountCategory, string> = {
  ASET: "Aset",
  LIABILITAS: "Liabilitas",
  EKUITAS: "Ekuitas",
  PENDAPATAN: "Pendapatan",
  BEBAN: "Beban",
};

export default function DashboardPage() {
  const { context, loadingContext, isAuthenticated, entities, actorLabel } =
    useEntityWorkspace();
  const [emptyCreateOpen, setEmptyCreateOpen] = useState(false);

  if (!context) {
    if (isAuthenticated && entities.length === 0) {
      return (
        <>
          <div
            data-testid="empty-entities-state"
            className="mx-auto flex max-w-2xl flex-col items-center gap-4 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-8 text-center"
          >
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F0FE] text-[#0B57D0]">
              <Plus className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-[20px] font-semibold text-[#1F1F1F]">
                Belum Ada Entitas
              </h1>
              <p className="text-[14px] leading-5 text-[#444746]">
                Selamat datang, <strong>{actorLabel}</strong>. Buat Entitas
                pertama Anda untuk mulai mengelola pembukuan SAK EMKM (opsional:
                isi dengan data contoh sintetis).
              </p>
            </div>
            <button
              type="button"
              data-testid="empty-create-entity-button"
              onClick={() => setEmptyCreateOpen(true)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 text-[14px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Buat Entitas Pertama</span>
            </button>
          </div>
          <CreateEntityModal
            open={emptyCreateOpen}
            onClose={() => setEmptyCreateOpen(false)}
          />
        </>
      );
    }
    return <DashboardSkeleton />;
  }

  const { entity, accounts, periods } = context;
  const activePeriod = periods[0];
  const cashAccounts = accounts.filter((a) => a.isCashOrBank);
  const isPeriodOpen = activePeriod?.status === "TERBUKA";

  const countByCategory = (Object.keys(CATEGORY_LABELS) as AccountCategory[]).map(
    (category) => ({
      category,
      label: CATEGORY_LABELS[category],
      count: accounts.filter((a) => a.category === category).length,
    }),
  );

  const quickActions = [
    {
      href: "/dokumen-agen",
      title: "Unggah Nota",
      desktopDescription:
        "Masukkan foto nota, faktur, atau mutasi bank untuk dirapikan otomatis.",
      mobileDescription: "Foto nota, faktur, atau mutasi bank",
      desktopCta: "Mulai unggah",
      icon: Upload,
      iconWrapperClass: "bg-[#E8F0FE] text-[#0B57D0]",
    },
    {
      href: "/gerbang-persetujuan",
      title: "Cek Persetujuan",
      desktopDescription:
        "Periksa dan setujui draf catatan sebelum masuk ke pembukuan resmi.",
      mobileDescription: `Tinjau ${context.pendingApprovalCount} draf sebelum masuk buku`,
      desktopCta: `Buka antrean (${context.pendingApprovalCount})`,
      icon: FileCheck2,
      iconWrapperClass: "bg-[#FEF7E0] text-[#8A4F00]",
    },
    {
      href: "/laporan-pajak",
      title: "Lihat Laporan",
      desktopDescription:
        "Tinjau Laba Rugi, Neraca, dan Ringkasan Pajak siap unduh PDF/CSV.",
      mobileDescription: "Unduh Laba Rugi, Neraca, dan Pajak",
      desktopCta: "Buka laporan",
      icon: FileBarChart2,
      iconWrapperClass: "bg-[#E6F4EA] text-[#137333]",
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-32 lg:gap-7 lg:pb-8">
      {/* 1. Entity Header */}
      <MotionFadeIn>
        <section
          aria-labelledby="active-entity-heading"
          className="flex flex-wrap items-start justify-between gap-3"
        >
        <div className="min-w-0 flex flex-col gap-1">
          <p className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#0B57D0]">
            Dashboard Entitas
          </p>
          <h1
            id="active-entity-heading"
            data-testid="active-entity-heading"
            className="font-headline text-[20px] font-semibold leading-7 tracking-[-0.1px] text-[#1F1F1F] lg:text-[24px] lg:leading-8 lg:tracking-[-0.25px] text-balance"
          >
            {entity.name}
          </h1>
          <p className="text-[13px] leading-[18px] text-[#444746] lg:text-[14px] lg:leading-5 text-pretty">
            {entity.businessType || "Usaha Mikro, Kecil, dan Menengah (UMKM)"}{" "}
            &bull;{" "}
            <span className="font-medium text-[#1F1F1F]">
              {entity.taxStatus === "PKP"
                ? "Pengusaha Kena Pajak (PKP)"
                : "Non-PKP (PPh Final UMKM 0,5%)"}
            </span>
            {entity.npwp ? (
              <>
                {" "}
                &bull;{" "}
                <span className="font-metric tabular-nums">
                  NPWP Sintetis: {entity.npwp}
                </span>
              </>
            ) : null}
          </p>
        </div>

        {loadingContext && (
          <span className="inline-flex shrink-0 items-center rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3 py-1 text-[12px] font-medium text-[#444746]">
            Menyegarkan data Entitas...
          </span>
        )}
        </section>
      </MotionFadeIn>

      {/* 2. Semantic KPI Row (2x2 compact on mobile, 4 cols on desktop) */}
      <section aria-label="Ringkasan metrik utama">
        <StaggerContainer className="grid grid-cols-2 items-stretch gap-3 lg:grid-cols-4 lg:gap-4">
        {/* KPI 1: Akun Kas & Bank */}
        <StaggerItem className="h-full min-w-0">
        <article className="flex h-full min-w-0 flex-col justify-between gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 transition-colors hover:border-[#BDC1C6] lg:gap-4 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
              Akun Kas &amp; Bank
            </h2>
            <Wallet
              className="h-5 w-5 shrink-0 text-[#1A73E8]"
              aria-hidden="true"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-metric truncate text-[16px] font-semibold leading-6 tracking-[-0.2px] text-[#1F1F1F] tabular-nums sm:text-[18px] lg:text-[22px] lg:leading-7">
              <AnimatedRupiah
                value={context.cashBalance}
                testId="dashboard-cash-balance"
              />
            </p>
            <p className="font-metric text-[12px] leading-4 text-[#5F6368] tabular-nums lg:text-[13px] lg:leading-[18px]">
              {cashAccounts.length} akun aktif
              {cashAccounts.length > 0
                ? ` (${cashAccounts.map((a) => a.code).join(", ")})`
                : ""}
            </p>
          </div>
        </article>
        </StaggerItem>

        {/* KPI 2: Gerbang Persetujuan (clickable) */}
        <StaggerItem className="h-full min-w-0">
        <Link
          href="/gerbang-persetujuan"
          className="flex h-full min-w-0 flex-col justify-between gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 transition-colors duration-150 ease-out hover:border-[#BDC1C6] hover:bg-[#F1F3F4]/40 lg:gap-4 lg:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
              Gerbang Persetujuan
            </h2>
            <ShieldCheck
              className="h-5 w-5 shrink-0 text-[#8A4F00]"
              aria-hidden="true"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-metric text-[18px] font-semibold leading-6 tracking-[-0.2px] text-[#1F1F1F] tabular-nums lg:text-[22px] lg:leading-7">
              <AnimatedCounter
                value={context.pendingApprovalCount}
                testId="dashboard-pending-approvals"
              />
            </p>
            {context.pendingApprovalCount > 0 ? (
              <p className="inline-flex items-center gap-1.5 text-[12px] font-medium leading-4 text-[#8A4F00]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[#F9AB00]"
                  aria-hidden="true"
                />
                <span>Menunggu persetujuan Anda</span>
              </p>
            ) : (
              <p className="text-[12px] leading-4 text-[#5F6368] lg:text-[13px] lg:leading-[18px]">
                Tidak ada pengajuan tertunda
              </p>
            )}
          </div>
        </Link>
        </StaggerItem>

        {/* KPI 3: Anomali Terbuka (clickable) */}
        <StaggerItem className="h-full min-w-0">
        <Link
          href="/rekonsiliasi-anomali"
          className="flex h-full min-w-0 flex-col justify-between gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 transition-colors duration-150 ease-out hover:border-[#BDC1C6] hover:bg-[#F1F3F4]/40 lg:gap-4 lg:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
              Anomali Terbuka
            </h2>
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${
                context.openAnomalyCount > 0
                  ? "text-[#C5221F]"
                  : "text-[#5F6368]"
              }`}
              aria-hidden="true"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-metric text-[18px] font-semibold leading-6 tracking-[-0.2px] text-[#1F1F1F] tabular-nums lg:text-[22px] lg:leading-7">
              <AnimatedCounter
                value={context.openAnomalyCount}
                testId="dashboard-open-anomalies"
              />
            </p>
            {context.openAnomalyCount > 0 ? (
              <p className="inline-flex items-center gap-1.5 text-[12px] font-medium leading-4 text-[#B3261E]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[#EA4335]"
                  aria-hidden="true"
                />
                <span>Perlu tinjauan &amp; tindak lanjut</span>
              </p>
            ) : (
              <p className="text-[12px] leading-4 text-[#5F6368] lg:text-[13px] lg:leading-[18px]">
                Belum ada risiko terdeteksi
              </p>
            )}
          </div>
        </Link>
        </StaggerItem>

        {/* KPI 4: Periode Akuntansi */}
        <StaggerItem className="h-full min-w-0">
        <article className="flex h-full min-w-0 flex-col justify-between gap-3 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 transition-colors hover:border-[#BDC1C6] lg:gap-4 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-medium leading-4 tracking-[0.15px] text-[#444746]">
              Periode Akuntansi
            </h2>
            <Calendar
              className={`h-5 w-5 shrink-0 ${
                isPeriodOpen ? "text-[#137333]" : "text-[#8A4F00]"
              }`}
              aria-hidden="true"
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-metric truncate text-[16px] font-semibold leading-6 tracking-[-0.2px] text-[#1F1F1F] tabular-nums sm:text-[18px] lg:text-[22px] lg:leading-7">
              {activePeriod?.label ?? "Belum tersedia"}
            </p>
            <p
              data-testid="dashboard-period-status"
              className={`text-[12px] font-medium leading-4 ${
                isPeriodOpen ? "text-[#137333]" : "text-[#8A4F00]"
              }`}
            >
              Status: {isPeriodOpen ? "Terbuka" : "Tutup Buku"}
            </p>
          </div>
        </article>
        </StaggerItem>
        </StaggerContainer>
      </section>

      {/* 3. Langkah Cepat (Stacked action list on mobile, 3 equal cards on desktop) */}
      <section
        aria-labelledby="langkah-cepat-heading"
        className="flex flex-col gap-3 lg:gap-4"
      >
        <h2
          id="langkah-cepat-heading"
          className="font-headline text-[16px] font-semibold leading-6 text-[#1F1F1F]"
        >
          Langkah Cepat
        </h2>

        <div
          data-testid="dashboard-quick-actions"
          className="divide-y divide-[#DADCE0] overflow-hidden rounded-xl border border-[#DADCE0] bg-[#FFFFFF] lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-4 lg:divide-y-0 lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent"
        >
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-[#F1F3F4]/60 lg:h-full lg:flex-col lg:items-start lg:justify-between lg:gap-4 lg:rounded-xl lg:border lg:border-[#DADCE0] lg:bg-[#FFFFFF] lg:p-6 lg:hover:border-[#BDC1C6] lg:hover:bg-[#F1F3F4]/40"
              >
                <div className="flex min-w-0 items-center gap-3 lg:flex-col lg:items-start lg:gap-2.5">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full lg:rounded-lg ${action.iconWrapperClass}`}
                    aria-hidden="true"
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5 lg:gap-1.5">
                    <h3 className="font-headline text-[14px] font-semibold leading-5 text-[#1F1F1F] lg:text-[16px] lg:leading-6">
                      {action.title}
                    </h3>
                    <p className="text-[13px] leading-[18px] text-[#444746] lg:hidden">
                      {action.mobileDescription}
                    </p>
                    <p className="hidden text-[13px] leading-[18px] text-[#444746] lg:block text-pretty">
                      {action.desktopDescription}
                    </p>
                  </div>
                </div>

                <ChevronRight
                  className="h-5 w-5 shrink-0 text-[#5F6368] lg:hidden"
                  aria-hidden="true"
                />

                <span className="font-metric hidden items-center gap-1.5 text-[14px] font-medium leading-5 text-[#0B57D0] tabular-nums lg:inline-flex">
                  <span>{action.desktopCta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4. Ringkasan Daftar Akun SAK EMKM */}
      <section
        aria-labelledby="sak-emkm-heading"
        className="flex flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-4 lg:gap-5 lg:p-6"
      >
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-col gap-1">
            <h2
              id="sak-emkm-heading"
              className="font-headline flex items-center gap-2 text-[16px] font-semibold leading-6 text-[#1F1F1F]"
            >
              <BookOpen
                className="h-4 w-4 shrink-0 text-[#1A73E8]"
                aria-hidden="true"
              />
              <span>Ringkasan Daftar Akun SAK EMKM</span>
            </h2>
            <p className="text-[13px] leading-[18px] text-[#5F6368]">
              Total{" "}
              <strong className="font-metric font-semibold text-[#1F1F1F] tabular-nums">
                <AnimatedCounter
                  value={accounts.length}
                  testId="dashboard-account-count"
                />
              </strong>{" "}
              akun aktif khusus untuk {entity.name}.
            </p>
          </div>
          <Link
            href="/jurnal-buku-besar"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 self-start rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-4 py-2 text-[13px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] sm:self-auto lg:min-h-[40px] lg:text-[14px]"
          >
            <span>Lihat Daftar Akun Lengkap</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </header>

        {/* Wrapped category chips on mobile, 5 equal tiles on desktop */}
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:grid lg:grid-cols-5 lg:items-stretch lg:gap-3">
          {countByCategory.map((item) => (
            <div
              key={item.category}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DADCE0]/80 bg-[#F1F3F4] px-3 py-1.5 lg:flex lg:flex-col lg:items-start lg:justify-between lg:gap-2 lg:rounded-lg lg:border-[#DADCE0] lg:bg-[#F8F9FA] lg:p-4"
            >
              <span className="text-[12px] font-medium leading-4 text-[#444746]">
                {item.label}
              </span>
              <span className="font-metric text-[12px] font-semibold leading-4 text-[#1F1F1F] tabular-nums lg:text-[18px] lg:leading-6">
                <span className="lg:hidden">(</span>
                {item.count}
                <span className="lg:hidden">)</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Mobile Floating Extended Action Button (+ Unggah Nota) */}
      <Link
        href="/dokumen-agen?focus=upload"
        data-testid="mobile-upload-fab"
        aria-label="Unggah nota atau bukti transaksi baru"
        className="m3-fab-shadow fixed right-3 bottom-[88px] z-30 inline-flex h-12 items-center gap-2 rounded-2xl bg-[#1A73E8] px-4 text-[13px] font-medium leading-5 text-[#FFFFFF] transition-colors duration-150 ease-out hover:bg-[#1557B0] lg:hidden"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
        <span>Unggah Nota</span>
      </Link>
    </div>
  );
}
