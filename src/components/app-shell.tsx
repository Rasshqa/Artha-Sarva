"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FileBarChart2,
  FileCheck2,
  FileText,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  MoreVertical,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { useEntityWorkspace } from "./entity-context";
import { ArvaCompanion } from "./arva";
import { usePrefersReducedMotion } from "./arva/use-arva-motion";
import { AgentChatDrawer } from "./chat";
import { CreateEntityModal } from "./create-entity-modal";
import { MobileEntitySheet } from "./mobile-entity-sheet";
import { SPRING_SNAPPY } from "./motion/primitives";
import { ArthaSarvaLogo } from "./ui/artha-sarva-logo";
import { StatusBadge } from "./ui/status-badge";

interface NavItem {
  href: string;
  label: string;
  subtitle?: string;
  icon: typeof LayoutDashboard;
  hasApprovalBadge?: boolean;
}

const NAV_GROUPS: { group: string; items: NavItem[] }[] = [
  {
    group: "HARIAN",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/dokumen-agen", label: "Dokumen & Agen", icon: FileText },
      {
        href: "/gerbang-persetujuan",
        label: "Gerbang Persetujuan",
        icon: ShieldCheck,
        hasApprovalBadge: true,
      },
    ],
  },
  {
    group: "PEMBUKUAN",
    items: [
      {
        href: "/jurnal-buku-besar",
        label: "Jurnal & Buku Besar",
        icon: BookOpen,
      },
      {
        href: "/rekonsiliasi-anomali",
        label: "Rekonsiliasi & Anomali",
        icon: FileCheck2,
      },
    ],
  },
  {
    group: "LAPORAN",
    items: [
      {
        href: "/laporan-pajak",
        label: "Laporan & Pajak",
        subtitle: "+ Jejak Audit",
        icon: FileBarChart2,
      },
    ],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isAuthenticated,
    actorLabel,
    entities,
    activeEntityId,
    context,
    loadingContext,
    resetting,
    notice,
    clearNotice,
    switchEntity,
    resetDemo,
    signOut,
    enterSandbox,
  } = useEntityWorkspace();

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [mobileEntitySheetOpen, setMobileEntitySheetOpen] = useState(false);
  const [demoPopoverOpen, setDemoPopoverOpen] = useState(false);
  const [mobileOverflowOpen, setMobileOverflowOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  const isPublicRoute =
    pathname === "/" || pathname === "/masuk" || pathname === "/daftar";

  const activeEntity = context?.entity;
  const activePeriod = context?.periods[0];
  const pendingApprovalCount = context?.pendingApprovalCount ?? 0;

  // Close popovers and mobile sheets on route changes
  useEffect(() => {
    if (pathname) {
      setDemoPopoverOpen(false);
      setMobileOverflowOpen(false);
      setMobileEntitySheetOpen(false);
    }
  }, [pathname]);

  // Dismiss popovers on Escape or outside click
  useEffect(() => {
    if (!demoPopoverOpen && !mobileOverflowOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDemoPopoverOpen(false);
        setMobileOverflowOpen(false);
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        headerRef.current &&
        event.target instanceof Node &&
        !headerRef.current.contains(event.target)
      ) {
        setDemoPopoverOpen(false);
        setMobileOverflowOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [demoPopoverOpen, mobileOverflowOpen]);

  function handleUploadCtaClick() {
    router.push("/dokumen-agen?focus=upload");
    window.dispatchEvent(new Event("artha-sarva:focus-upload"));
  }

  function handleOpenCreateFromMobileSheet() {
    setMobileEntitySheetOpen(false);
    setCreateModalOpen(true);
  }

  const taxLabel = activeEntity?.taxStatus === "PKP" ? "PKP" : "Non-PKP";
  const taxpayerLabel =
    activeEntity?.taxpayerType === "BADAN" ? "Badan" : "Orang Pribadi";
  const periodStatusLabel =
    activePeriod?.status === "TUTUP_BUKU" ? "Tutup Buku" : "Terbuka";

  if (isPublicRoute) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F9FA]">
      {/* Sticky Top App Bar (Desktop + Mobile) */}
      <header
        ref={headerRef}
        className="sticky top-0 z-30 border-b border-[#DADCE0] bg-[#FFFFFF]"
      >
        {/* Desktop Top Utility Bar (>= 1024px) */}
        <div className="hidden h-16 items-center justify-between gap-3 px-5 lg:flex xl:gap-4 xl:px-8">
          <div className="flex shrink-0 items-center">
            <Link
              href="/dashboard"
              className="rounded-lg focus-visible:outline-2 focus-visible:outline-[#0B57D0]"
            >
              <ArthaSarvaLogo />
            </Link>
          </div>

          {/* Center: Native Entitas Switcher + Classification Chips + Create CTA */}
          <div className="flex min-w-0 items-center gap-2">
            <div className="relative flex items-center">
              <label htmlFor="entity-switcher" className="sr-only">
                Entitas Aktif
              </label>
              <select
                id="entity-switcher"
                data-testid="entity-switcher"
                aria-label="Entitas Aktif"
                value={activeEntityId}
                disabled={loadingContext || resetting}
                onChange={(e) => void switchEntity(e.target.value)}
                className="min-w-[180px] max-w-[260px] cursor-pointer appearance-none truncate whitespace-nowrap rounded-lg border border-[#DADCE0] bg-[#F8F9FA] py-[9px] pr-8 pl-3 text-[14px] font-medium leading-5 text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] focus:border-[#1A73E8] focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/30 disabled:opacity-60"
              >
                {entities.map((entity) => (
                  <option key={entity.id} value={entity.id}>
                    {entity.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 h-4 w-4 text-[#5F6368]"
                aria-hidden="true"
              />
            </div>

            {activeEntity && (
              <>
                <StatusBadge
                  testId="active-entity-tax-badge"
                  variant={
                    activeEntity.taxStatus === "PKP" ? "info" : "success"
                  }
                  className="shrink-0"
                >
                  {taxLabel}
                </StatusBadge>
                <StatusBadge variant="neutral" className="shrink-0">
                  {taxpayerLabel}
                </StatusBadge>
              </>
            )}

            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              data-testid="open-create-entity-button"
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[14px] font-medium leading-5 text-[#0B57D0] transition-colors duration-150 ease-out hover:bg-[#D3E3FD]/40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Entitas Baru</span>
            </button>
          </div>

          {/* Right: Period Pill, Synthetic Data Indicator, Reset Button */}
          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium leading-4 ${
                activePeriod?.status === "TUTUP_BUKU"
                  ? "bg-[#FEF7E0] text-[#8A4F00]"
                  : "bg-[#E6F4EA] text-[#137333]"
              }`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  activePeriod?.status === "TUTUP_BUKU"
                    ? "bg-[#F9AB00]"
                    : "bg-[#137333]"
                }`}
                aria-hidden="true"
              />
              <span data-testid="active-period-label">
                {activePeriod?.label ?? "Belum tersedia"}
              </span>
              {activePeriod && (
                <>
                  <span aria-hidden="true">&bull;</span>
                  <span>{periodStatusLabel}</span>
                </>
              )}
            </span>

            {isAuthenticated ? (
              <>
                <span
                  data-testid="account-actor-badge"
                  className="inline-flex max-w-[200px] shrink-0 items-center gap-1.5 rounded-full bg-[#E8F0FE] px-3 py-1 text-[12px] font-medium leading-4 text-[#0B57D0]"
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{actorLabel}</span>
                </span>

                <button
                  type="button"
                  onClick={() => void enterSandbox()}
                  data-testid="switch-to-sandbox-button"
                  className="inline-flex shrink-0 items-center justify-center rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-medium leading-4 text-[#444746] transition-colors hover:bg-[#F1F3F4]"
                >
                  Sandbox
                </button>

                <button
                  type="button"
                  onClick={() => void signOut()}
                  data-testid="sign-out-button"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3.5 py-1.5 text-[12px] font-medium leading-4 text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="synthetic-data-banner"
                  aria-expanded={demoPopoverOpen}
                  aria-controls="synthetic-data-popover"
                  onClick={() => {
                    setMobileOverflowOpen(false);
                    setDemoPopoverOpen((prev) => !prev);
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FEF7E0] px-3 py-1 text-[12px] font-medium leading-4 text-[#8A4F00] transition-colors duration-150 ease-out hover:bg-[#FDE9B0]"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[#F9AB00]"
                    aria-hidden="true"
                  />
                  <span>Data Demo Sintetis</span>
                </button>

                <button
                  type="button"
                  onClick={() => void resetDemo()}
                  disabled={resetting}
                  data-testid="reset-demo-button"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-4 py-1.5 text-[12px] font-medium leading-4 text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] disabled:opacity-60"
                >
                  <RotateCcw
                    className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{resetting ? "Mereset..." : "Reset Data Demo"}</span>
                </button>

                <Link
                  href="/masuk"
                  data-testid="header-login-link"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3.5 py-1.5 text-[12px] font-medium leading-4 text-[#FFFFFF] transition-colors hover:bg-[#1557B0]"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Masuk</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Mobile Compact Sticky Header (< 1024px) */}
        <div className="lg:hidden" data-testid="mobile-header">
          <div className="flex min-h-[64px] items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <Link
                href="/dashboard"
                aria-label="Beranda Artha Sarva"
                className="shrink-0 rounded-lg"
              >
                <ArthaSarvaLogo showWordmark={false} compact />
              </Link>

              <button
                type="button"
                data-testid="mobile-entity-switcher-trigger"
                onClick={() => {
                  setDemoPopoverOpen(false);
                  setMobileOverflowOpen(false);
                  setMobileEntitySheetOpen(true);
                }}
                aria-label={`Ganti atau tambah entitas aktif: ${activeEntity?.name ?? "Pilih Entitas"}`}
                className="inline-flex min-h-[48px] min-w-0 flex-1 items-center gap-1 rounded-full px-2 text-left transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
              >
                <span className="min-w-0 truncate text-[14px] font-semibold leading-5 text-[#1F1F1F]">
                  {activeEntity?.name ?? "Pilih Entitas"}
                </span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-[#5F6368]"
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {isAuthenticated ? (
                <span
                  data-testid="mobile-account-pill"
                  className="inline-flex min-h-[36px] max-w-[112px] items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[12px] font-medium leading-4 text-[#0B57D0]"
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{actorLabel.split(" (")[0]}</span>
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="mobile-demo-pill"
                  aria-expanded={demoPopoverOpen}
                  aria-controls="synthetic-data-popover"
                  onClick={() => {
                    setMobileOverflowOpen(false);
                    setDemoPopoverOpen((prev) => !prev);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#FEF7E0] px-2.5 py-1 text-[12px] font-medium leading-4 text-[#8A4F00]"
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F9AB00]"
                    aria-hidden="true"
                  />
                  <span>Demo</span>
                </button>
              )}

              <button
                type="button"
                data-testid="mobile-overflow-button"
                aria-label="Menu opsi dan reset data demo"
                aria-expanded={mobileOverflowOpen}
                aria-controls="mobile-overflow-menu"
                onClick={() => {
                  setDemoPopoverOpen(false);
                  setMobileOverflowOpen((prev) => !prev);
                }}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full text-[#444746] transition-colors duration-150 ease-out hover:bg-[#F1F3F4]"
              >
                <MoreVertical className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#DADCE0]/60 bg-[#F8F9FA] px-4 py-1.5">
            <span className="truncate text-[12px] font-medium leading-4 text-[#444746]">
              {taxLabel} &bull; {activePeriod?.label ?? "Periode belum ada"}{" "}
              &bull; {periodStatusLabel}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium leading-4 text-[#137333]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aktif</span>
            </span>
          </div>
        </div>

        {/* Shared Synthetic-Data Disclaimer Popover (single DOM instance) */}
        {demoPopoverOpen && (
          <section
            id="synthetic-data-popover"
            data-testid="synthetic-data-popover"
            aria-label="Informasi Mode Demo Instan"
            className="m3-dialog-shadow absolute top-[calc(100%+6px)] right-3 z-40 w-[min(340px,calc(100vw-24px))] rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-4 lg:right-8"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FEF7E0] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#8A4F00]">
                  Mode Demo Instan
                </span>
                <p className="mt-1 text-[13px] leading-[18px] text-[#444746]">
                  Seluruh data UMKM bersifat{" "}
                  <strong className="font-semibold text-[#1F1F1F]">
                    100% sintetis/fiktif
                  </strong>{" "}
                  (tanpa PII atau data keuangan nyata).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDemoPopoverOpen(false)}
                aria-label="Tutup pemberitahuan mode demo"
                className="-mr-1 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F1F3F4]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {/* Mobile Overflow Menu */}
        {mobileOverflowOpen && (
          <div
            id="mobile-overflow-menu"
            data-testid="mobile-overflow-menu"
            role="menu"
            aria-label="Menu opsi pembukuan demo"
            className="m3-dialog-shadow absolute top-[62px] right-3 z-40 flex w-[min(320px,calc(100vw-24px))] flex-col gap-3 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-4 lg:hidden"
          >
            {isAuthenticated ? (
              <>
                <div className="flex flex-col gap-1 rounded-xl bg-[#E8F0FE] p-3 text-[#0B57D0]">
                  <span className="text-[11px] font-semibold uppercase tracking-wide">
                    Akun Terdaftar
                  </span>
                  <p className="text-[13px] font-medium leading-4 text-[#1F1F1F]">
                    {actorLabel}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMobileOverflowOpen(false);
                    void enterSandbox();
                  }}
                  data-testid="mobile-switch-to-sandbox-button"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-4 text-[14px] font-medium text-[#1F1F1F] hover:bg-[#F1F3F4]"
                >
                  <span>Beralih ke Sesi Sandbox</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMobileOverflowOpen(false);
                    void signOut();
                  }}
                  data-testid="mobile-sign-out-button"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[14px] font-medium text-[#1F1F1F] hover:bg-[#F1F3F4]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-1 rounded-xl bg-[#FEF7E0] p-3 text-[#8A4F00]">
                  <span className="text-[12px] font-semibold uppercase tracking-wide">
                    Mode Demo Instan
                  </span>
                  <p className="text-[12px] leading-4">
                    Seluruh data UMKM bersifat{" "}
                    <strong className="font-semibold">
                      100% sintetis/fiktif
                    </strong>{" "}
                    (tanpa PII atau data keuangan nyata).
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMobileOverflowOpen(false);
                    void resetDemo();
                  }}
                  disabled={resetting}
                  data-testid="mobile-reset-demo-button"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#747775] bg-[#FFFFFF] px-4 text-[14px] font-medium text-[#1F1F1F] transition-colors duration-150 ease-out hover:bg-[#F1F3F4] disabled:opacity-60"
                >
                  <RotateCcw
                    className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{resetting ? "Mereset..." : "Reset Data Demo"}</span>
                </button>

                <Link
                  href="/masuk"
                  role="menuitem"
                  data-testid="mobile-login-link"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-4 text-[14px] font-medium text-[#FFFFFF] hover:bg-[#1557B0]"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Masuk / Daftar Akun</span>
                </Link>
              </>
            )}
          </div>
        )}
      </header>

      {/* Global Notice Bar */}
      <AnimatePresence initial={false}>
        {notice && (
          <motion.div
            key="workspace-notice"
            role="status"
            data-testid="workspace-notice"
            initial={prefersReducedMotion ? false : { opacity: 0.01, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY}
            className="relative z-20 flex items-center justify-between gap-4 border-b border-[#DADCE0] bg-[#E6F4EA] px-4 py-2.5 text-[13px] font-medium text-[#137333] lg:px-8"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={clearNotice}
              className="shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold text-[#137333] hover:bg-[#137333]/10"
            >
              Tutup
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Workspace Body: Left Rail + Main Canvas */}
      <div className="flex flex-1">
        {/* Desktop Left Navigation Rail (264px, #F8F9FA) */}
        <aside
          aria-label="Menu navigasi desktop"
          className="hidden w-[264px] shrink-0 flex-col gap-6 border-r border-[#DADCE0] bg-[#F8F9FA] p-4 lg:sticky lg:top-16 lg:flex lg:h-[calc(100vh-4rem)] lg:overflow-y-auto"
        >
          <div>
            <button
              type="button"
              onClick={handleUploadCtaClick}
              data-testid="sidebar-upload-cta"
              className="drive-pill-shadow inline-flex min-h-[48px] items-center gap-3 rounded-full border border-[#DADCE0]/70 bg-[#FFFFFF] px-6 py-3 text-[14px] font-medium leading-5 text-[#1F1F1F] transition-shadow duration-150 ease-out"
            >
              <Plus className="h-5 w-5 text-[#1A73E8]" aria-hidden="true" />
              <span>Unggah Dokumen</span>
            </button>
          </div>

          <nav className="flex flex-col gap-6" aria-label="Navigasi utama">
            {NAV_GROUPS.map((section) => (
              <div key={section.group} className="flex flex-col gap-1">
                <div className="px-3 pb-1">
                  <span className="text-[12px] font-semibold uppercase leading-4 tracking-[0.5px] text-[#5F6368]">
                    {section.group}
                  </span>
                </div>
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative flex items-center justify-between gap-2 rounded-full px-3 py-2.5 text-[14px] font-medium leading-5 transition-colors duration-150 ease-out ${
                        isActive
                          ? "font-semibold text-[#041E49]"
                          : "text-[#444746] hover:bg-[#F1F3F4]"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="desktop-sidebar-active-pill"
                          transition={
                            prefersReducedMotion ? { duration: 0.01 } : SPRING_SNAPPY
                          }
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-[#D3E3FD]"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            isActive ? "text-[#041E49]" : "text-[#5F6368]"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block truncate">{item.label}</span>
                          {item.subtitle && (
                            <span
                              className={`block text-[11px] font-normal leading-4 ${
                                isActive ? "text-[#041E49]/80" : "text-[#5F6368]"
                              }`}
                            >
                              {item.subtitle}
                            </span>
                          )}
                        </span>
                      </span>

                      {item.hasApprovalBadge && (
                        <span
                          data-testid="approval-gate-badge"
                          className={`font-metric relative z-10 inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-full px-2 text-[12px] font-medium tabular-nums ${
                            pendingApprovalCount > 0
                              ? "bg-[#FEF7E0] text-[#8A4F00]"
                              : "bg-[#F1F3F4] text-[#444746]"
                          }`}
                        >
                          {pendingApprovalCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Content Canvas with Mobile Bottom Nav Clearance */}
        <main className="min-w-0 flex-1 bg-[#F8F9FA] px-4 py-5 pb-28 lg:px-8 lg:py-8 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Fixed 5-Tab Material 3 Mobile Bottom Navigation Bar (< 1024px) */}
      <nav
        data-testid="mobile-bottom-nav"
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#DADCE0] bg-[#FFFFFF] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid h-[80px] max-w-lg grid-cols-5 items-center px-1">
          <Link
            href="/dashboard"
            data-testid="mobile-nav-beranda"
            aria-current={pathname === "/dashboard" ? "page" : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 ${
              pathname === "/dashboard"
                ? "text-[#041E49]"
                : "text-[#444746] hover:text-[#1F1F1F]"
            }`}
          >
            <span
              className={`inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150 ${
                pathname === "/dashboard" ? "bg-[#D3E3FD]" : ""
              }`}
            >
              <Home className="h-5 w-5" aria-hidden="true" />
            </span>
            <span
              className={`text-[11px] leading-4 ${
                pathname === "/dashboard" ? "font-semibold" : "font-medium"
              }`}
            >
              Beranda
            </span>
          </Link>

          <Link
            href="/dokumen-agen"
            data-testid="mobile-nav-dokumen"
            aria-current={
              pathname.startsWith("/dokumen-agen") ? "page" : undefined
            }
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 ${
              pathname.startsWith("/dokumen-agen")
                ? "text-[#041E49]"
                : "text-[#444746] hover:text-[#1F1F1F]"
            }`}
          >
            <span
              className={`inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150 ${
                pathname.startsWith("/dokumen-agen") ? "bg-[#D3E3FD]" : ""
              }`}
            >
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <span
              className={`text-[11px] leading-4 ${
                pathname.startsWith("/dokumen-agen")
                  ? "font-semibold"
                  : "font-medium"
              }`}
            >
              Dokumen
            </span>
          </Link>

          <Link
            href="/gerbang-persetujuan"
            data-testid="mobile-nav-persetujuan"
            aria-current={
              pathname.startsWith("/gerbang-persetujuan") ? "page" : undefined
            }
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 ${
              pathname.startsWith("/gerbang-persetujuan")
                ? "text-[#041E49]"
                : "text-[#444746] hover:text-[#1F1F1F]"
            }`}
          >
            <span
              className={`relative inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150 ${
                pathname.startsWith("/gerbang-persetujuan") ? "bg-[#D3E3FD]" : ""
              }`}
            >
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <span
                data-testid="mobile-approval-gate-badge"
                className={`font-metric absolute -top-0.5 right-1 inline-flex h-4 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums ${
                  pendingApprovalCount > 0
                    ? "bg-[#FEF7E0] text-[#8A4F00]"
                    : "bg-[#F1F3F4] text-[#444746]"
                }`}
              >
                {pendingApprovalCount}
              </span>
            </span>
            <span
              className={`text-[11px] leading-4 ${
                pathname.startsWith("/gerbang-persetujuan")
                  ? "font-semibold"
                  : "font-medium"
              }`}
            >
              Persetujuan
            </span>
          </Link>

          <Link
            href="/jurnal-buku-besar"
            data-testid="mobile-nav-buku"
            aria-current={
              pathname.startsWith("/jurnal-buku-besar") ||
              pathname.startsWith("/rekonsiliasi-anomali")
                ? "page"
                : undefined
            }
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 ${
              pathname.startsWith("/jurnal-buku-besar") ||
              pathname.startsWith("/rekonsiliasi-anomali")
                ? "text-[#041E49]"
                : "text-[#444746] hover:text-[#1F1F1F]"
            }`}
          >
            <span
              className={`inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150 ${
                pathname.startsWith("/jurnal-buku-besar") ||
                pathname.startsWith("/rekonsiliasi-anomali")
                  ? "bg-[#D3E3FD]"
                  : ""
              }`}
            >
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <span
              className={`text-[11px] leading-4 ${
                pathname.startsWith("/jurnal-buku-besar") ||
                pathname.startsWith("/rekonsiliasi-anomali")
                  ? "font-semibold"
                  : "font-medium"
              }`}
            >
              Buku
            </span>
          </Link>

          <Link
            href="/laporan-pajak"
            data-testid="mobile-nav-laporan"
            aria-current={
              pathname.startsWith("/laporan-pajak") ? "page" : undefined
            }
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 ${
              pathname.startsWith("/laporan-pajak")
                ? "text-[#041E49]"
                : "text-[#444746] hover:text-[#1F1F1F]"
            }`}
          >
            <span
              className={`inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150 ${
                pathname.startsWith("/laporan-pajak") ? "bg-[#D3E3FD]" : ""
              }`}
            >
              <FileBarChart2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span
              className={`text-[11px] leading-4 ${
                pathname.startsWith("/laporan-pajak")
                  ? "font-semibold"
                  : "font-medium"
              }`}
            >
              Laporan
            </span>
          </Link>
        </div>
      </nav>

      {/* Mobile Entity Switcher Bottom Sheet (closes before CreateEntityModal opens) */}
      <MobileEntitySheet
        open={mobileEntitySheetOpen}
        onClose={() => setMobileEntitySheetOpen(false)}
        onOpenCreateEntity={handleOpenCreateFromMobileSheet}
      />

      {/* Responsive Tambah Entitas UMKM Dialog / Bottom Sheet */}
      <CreateEntityModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
      />

      {/* Floating Arva 2D interactive companion & Percakapan Agen drawer */}
      <ArvaCompanion />
      <AgentChatDrawer />
    </div>
  );
}
