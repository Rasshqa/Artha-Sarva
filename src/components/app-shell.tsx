"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CalendarClock,
  FileBarChart2,
  FileUp,
  LayoutDashboard,
  Menu,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEntityWorkspace } from "./entity-context";
import { CreateEntityModal } from "./create-entity-modal";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dokumen-agen", label: "Dokumen & Agen", icon: FileUp },
  { href: "/jurnal-buku-besar", label: "Jurnal & Buku Besar", icon: BookOpen },
  {
    href: "/rekonsiliasi-anomali",
    label: "Rekonsiliasi & Anomali",
    icon: AlertTriangle,
  },
  {
    href: "/gerbang-persetujuan",
    label: "Gerbang Persetujuan",
    icon: ShieldCheck,
    badge: 0,
  },
  {
    href: "/laporan-pajak",
    label: "Laporan & Pajak",
    subtitle: "+ Jejak Audit",
    icon: FileBarChart2,
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    entities,
    activeEntityId,
    context,
    loadingContext,
    resetting,
    notice,
    clearNotice,
    switchEntity,
    resetDemo,
  } = useEntityWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const activeEntity = context?.entity;
  const activePeriod = context?.periods[0];
  const pendingApprovalCount = context?.pendingApprovalCount ?? 0;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div>
          <span className="text-base font-bold tracking-tight text-white">
            Artha Sarva
          </span>
          <p className="text-[11px] text-slate-400">
            Pembukuan Agen AI &bull; SAK EMKM
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Tutup navigasi"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Entitas Switcher */}
      <div className="border-b border-slate-800 px-4 py-4">
        <div className="flex items-center justify-between">
          <label
            htmlFor="entity-switcher"
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
          >
            <Building2 className="h-3.5 w-3.5" />
            Entitas Aktif
          </label>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            data-testid="open-create-entity-button"
            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-slate-700"
          >
            <Plus className="h-3 w-3" />
            Baru
          </button>
        </div>

        <select
          id="entity-switcher"
          data-testid="entity-switcher"
          value={activeEntityId}
          disabled={loadingContext || resetting}
          onChange={(e) => void switchEntity(e.target.value)}
          className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-white focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        >
          {entities.map((entity) => (
            <option key={entity.id} value={entity.id}>
              {entity.name}
            </option>
          ))}
        </select>

        {activeEntity && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span
              data-testid="active-entity-tax-badge"
              className={`rounded-full px-2 py-0.5 font-semibold ${
                activeEntity.taxStatus === "PKP"
                  ? "bg-sky-500/20 text-sky-300"
                  : "bg-emerald-500/20 text-emerald-300"
              }`}
            >
              {activeEntity.taxStatus === "PKP" ? "PKP" : "Non-PKP"}
            </span>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">
              {activeEntity.taxpayerType === "BADAN" ? "Badan" : "Orang Pribadi"}
            </span>
          </div>
        )}
      </div>

      {/* 6-View Navigation */}
      <nav aria-label="Navigasi utama" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-emerald-600/20 text-emerald-300"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>
                  {item.label}
                  {item.subtitle && (
                    <span className="block text-[10px] font-normal text-slate-400">
                      {item.subtitle}
                    </span>
                  )}
                </span>
              </span>
              {typeof item.badge === "number" && (
                <span
                  data-testid="approval-gate-badge"
                  className={`tabular-nums rounded-full px-2 py-0.5 text-xs font-semibold ${
                    pendingApprovalCount > 0
                      ? "bg-amber-400 text-slate-950"
                      : "bg-slate-800 text-slate-200"
                  }`}
                >
                  {pendingApprovalCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Active Periode Akuntansi Footer */}
      <div className="border-t border-slate-800 px-4 py-3.5 text-xs text-slate-300">
        <div className="flex items-center gap-2 text-slate-400">
          <CalendarClock className="h-3.5 w-3.5" />
          <span>Periode Akuntansi</span>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <span className="font-medium text-white" data-testid="active-period-label">
            {activePeriod?.label ?? "Belum tersedia"}
          </span>
          {activePeriod && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                activePeriod.status === "TERBUKA"
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-amber-500/20 text-amber-300"
              }`}
            >
              {activePeriod.status === "TERBUKA" ? "Terbuka" : "Tutup Buku"}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu navigasi"
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Synthetic-Data Notice Banner & Reset Data Demo */}
        <header
          data-testid="synthetic-data-banner"
          className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-amber-950 lg:px-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                data-testid="mobile-menu-button"
                className="rounded-lg border border-amber-300 bg-white p-1.5 text-slate-700 hover:bg-amber-100 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="rounded-md bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                Mode Demo Instan
              </span>
              <span>
                Seluruh data UMKM bersifat{" "}
                <strong>100% sintetis/fiktif</strong> (tanpa PII atau data
                keuangan nyata).
              </span>
            </div>

            <button
              type="button"
              onClick={() => void resetDemo()}
              disabled={resetting}
              data-testid="reset-demo-button"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 shadow-xs transition-colors hover:bg-amber-100 disabled:opacity-60"
            >
              <RotateCcw
                className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`}
              />
              {resetting ? "Mereset..." : "Reset Data Demo"}
            </button>
          </div>
        </header>

        {notice && (
          <div
            role="status"
            data-testid="workspace-notice"
            className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-900 lg:px-8"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={clearNotice}
              className="ml-4 text-emerald-700 hover:text-emerald-950"
            >
              Tutup
            </button>
          </div>
        )}

        <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>

      <CreateEntityModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
      />
    </div>
  );
}
