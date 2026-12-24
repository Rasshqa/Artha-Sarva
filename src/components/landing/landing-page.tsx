"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileBarChart2,
  FileText,
  Lock,
  LogIn,
  MessageSquare,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Waypoints,
} from "lucide-react";
import { ARVA_STATE_META, ArvaAvatar, type ArvaState } from "@/components/arva";
import { usePrefersReducedMotion } from "@/components/arva/use-arva-motion";
import {
  SPRING_GENTLE,
  SPRING_SNAPPY,
  VIEWPORT_ONCE,
} from "@/components/motion";
import { ArthaSarvaLogo } from "@/components/ui/artha-sarva-logo";

interface ShowcaseStage {
  id: string;
  step: string;
  title: string;
  badge: string;
  tone: "blue" | "amber" | "green";
  arvaState: ArvaState;
  icon: typeof FileText;
  summary: string;
  detailTitle: string;
  detailDescription: string;
  highlights: string[];
  guarantee: string;
}

const PIPELINE_STAGES: ShowcaseStage[] = [
  {
    id: "dokumen",
    step: "01",
    title: "Dokumen Sumber",
    badge: "Input Fleksibel",
    tone: "blue",
    arvaState: "understanding",
    icon: FileText,
    summary: "Nota belanja, faktur pemasok, bukti transfer WA, dan Mutasi Bank CSV/XLSX.",
    detailTitle: "Dari bukti harian menjadi data terstruktur",
    detailDescription:
      "Unggah foto nota, PDF faktur, atau file mutasi rekening tanpa perlu mengetik ulang baris demi baris. Bidang berkeyakinan rendah (< 75%) otomatis ditandai untuk pemeriksaan manusia.",
    highlights: [
      "Nota Belanja & Faktur",
      "Bukti Transfer WA",
      "Mutasi Bank CSV/XLSX",
      "Validasi Skor Keyakinan",
    ],
    guarantee: "Setiap Draf Jurnal tetap terhubung ke Dokumen Sumber aslinya.",
  },
  {
    id: "agen",
    step: "02",
    title: "Agen Pembukuan",
    badge: "13 Tool Otonom",
    tone: "blue",
    arvaState: "analyzing",
    icon: Waypoints,
    summary: "13 tool otonom mengekstrak bukti, rekonsiliasi bank, mendeteksi Anomali, dan menyusun Draf Jurnal.",
    detailTitle: "Orkestrasi 13 tool otonom yang transparan",
    detailDescription:
      "Agen Pembukuan memecah instruksi Bahasa Indonesia menjadi rencana kerja terukur: menelusuri dokumen, mencocokkan Mutasi Bank, memindai 5 kelas Anomali, lalu menyiapkan Draf Jurnal berpasangan (Debit = Kredit).",
    highlights: [
      "13 Tool Otonom Terstruktur",
      "Deteksi 5 Kelas Anomali",
      "Rekonsiliasi Bank Otomatis",
      "Cek Sitasi Pajak & Regulasi",
    ],
    guarantee: "Tool otonom tidak pernah menulis langsung ke Buku Besar resmi.",
  },
  {
    id: "hitl",
    step: "03",
    title: "Gerbang Persetujuan",
    badge: "Jeda Wajib HITL",
    tone: "amber",
    arvaState: "validating",
    icon: ShieldCheck,
    summary: "Eksekusi otomatis berhenti di perisai amber. Manusia memeriksa bukti, mengedit, menyetujui, atau menolak.",
    detailTitle: "Kendali penuh manusia yang dikunci oleh kode",
    detailDescription:
      "Semua tindakan berisiko tinggi (posting jurnal, Jurnal Koreksi, Tutup Buku Periode Akuntansi, dan finalisasi Ringkasan Pajak) wajib berhenti di Gerbang Persetujuan sampai pemilik atau akuntan mengambil keputusan eksplisit.",
    highlights: [
      "Setujui & Posting",
      "Ubah & Setujui Inline",
      "Tolak dengan Alasan Wajib",
      "Rekam Aktor & Waktu",
    ],
    guarantee: "Ditegakkan di lapisan database & service (ADR-0001), bukan sekadar prompt.",
  },
  {
    id: "laporan",
    step: "04",
    title: "Laporan & Pajak",
    badge: "SAK EMKM Siap Unduh",
    tone: "green",
    arvaState: "report_success",
    icon: FileBarChart2,
    summary: "Laporan Keuangan SAK EMKM seimbang, Ringkasan Pajak, dan Jejak Audit permanen siap PDF/CSV.",
    detailTitle: "Laporan Keuangan akurat dan Ringkasan Pajak tertelusur",
    detailDescription:
      "Laba Rugi dan Laporan Posisi Keuangan (Neraca) dihitung secara deterministik dari Buku Besar. Ringkasan Pajak Non-PKP (PPh Final 0,5%) dan PKP (PPN 11%) dilengkapi tautan regulasi resmi.",
    highlights: [
      "Laba Rugi & Neraca Seimbang",
      "Ringkasan Pajak 0,5% & 11%",
      "Ekspor PDF & CSV",
      "Jejak Audit Permanen",
    ],
    guarantee: "Jurnal Terposting terkunci imutabel dan hanya bisa dikoreksi lewat Jurnal Koreksi.",
  },
];

const HERO_MOODS: { state: ArvaState; label: string; line: string }[] = [
  {
    state: "greeting",
    label: "Sapaan",
    line: "Halo! Saya Arva, asisten pembukuan Anda. Gerakkan kursor atau klik saya untuk mencoba ekspresi.",
  },
  {
    state: "analyzing",
    label: "Analisis",
    line: "Saya menjalankan 13 tool otonom untuk memeriksa nota, Mutasi Bank, dan 5 kelas Anomali.",
  },
  {
    state: "validating",
    label: "Gerbang HITL",
    line: "Berhenti sejenak! Semua posting jurnal wajib mendapat persetujuan Anda di Gerbang Persetujuan.",
  },
  {
    state: "report_success",
    label: "Laporan",
    line: "Neraca Seimbang! Laporan Keuangan SAK EMKM dan Ringkasan Pajak siap diunduh ke PDF/CSV.",
  },
  {
    state: "thanks",
    label: "Terima Kasih!",
    line: "Terima kasih! Keputusan Anda sudah dicatat rapi ke dalam Jejak Audit permanen.",
  },
];

const FEATURE_CARDS = [
  {
    icon: Lock,
    title: "Sesi Sandbox Terisolasi (24 Jam)",
    description:
      "Setiap pengunjung QR atau juri langsung menerima dua Entitas sintetis terpisah (owner_scope). Mereset demo tidak memengaruhi pengunjung lain.",
    accent: "bg-[#E8F0FE] text-[#0B57D0]",
  },
  {
    icon: BookOpenCheck,
    title: "Buku Besar Imutabel & Jurnal Koreksi",
    description:
      "Jurnal Terposting tidak dapat dihapus diam-diam. Setiap perbaikan selalu melalui Jurnal Koreksi baru dengan rekam state sebelum dan sesudah.",
    accent: "bg-[#E6F4EA] text-[#137333]",
  },
  {
    icon: MessageSquare,
    title: "Kolaborasi Manusia dan AI yang Tenang",
    description:
      "Dirancang akrab seperti Google Workspace Light Mode dengan Arva 12 ekspresi, checklist bahasa sederhana, dan tanpa estetika terminal gelap.",
    accent: "bg-[#FEF7E0] text-[#8A4F00]",
  },
  {
    icon: Scale,
    title: "Regulasi Pajak Indonesia Terintegrasi",
    description:
      "Mendukung rezim Non-PKP (PPh Final UMKM 0,5%, PP 55/2022) dan PKP (PPN 11%, UU HPP & PMK PPN) beserta sitasi pasal yang dapat dicari.",
    accent: "bg-[#E8F0FE] text-[#0B57D0]",
  },
];

export function LandingPage() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [selectedStageIndex, setSelectedStageIndex] = useState(2);
  const [cyclePaused, setCyclePaused] = useState(false);
  const [heroMood, setHeroMood] = useState<ArvaState>("greeting");
  const [heroLine, setHeroLine] = useState(HERO_MOODS[0].line);
  const [clickCount, setClickCount] = useState(0);

  // Subtle auto-cycle across the 4 workflow stages (pauses on interaction or reduced motion)
  useEffect(() => {
    if (prefersReducedMotion || cyclePaused) return;
    const timer = window.setInterval(() => {
      setSelectedStageIndex((prev) => (prev + 1) % PIPELINE_STAGES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, cyclePaused]);

  const activeStage = PIPELINE_STAGES[selectedStageIndex];

  const handleArvaClick = () => {
    const nextMood = HERO_MOODS[(clickCount + 1) % HERO_MOODS.length];
    setClickCount((c) => c + 1);
    setHeroMood(nextMood.state);
    setHeroLine(nextMood.line);
  };

  const handleSelectStage = (index: number) => {
    setCyclePaused(true);
    setSelectedStageIndex(index);
    const stage = PIPELINE_STAGES[index];
    setHeroMood(stage.arvaState);
    setHeroLine(stage.summary);
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8F9FA] text-[#1F1F1F]">
      {/* Sticky Minimal Light-Mode Public Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#DADCE0] bg-[#FFFFFF]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0B57D0]"
          >
            <ArthaSarvaLogo />
          </Link>

          <nav
            aria-label="Navigasi halaman utama"
            className="hidden items-center gap-6 text-[14px] font-medium text-[#444746] md:flex"
          >
            <a href="#alur-kerja" className="transition-colors hover:text-[#0B57D0]">
              Alur Kerja
            </a>
            <a href="#keunggulan" className="transition-colors hover:text-[#0B57D0]">
              Keunggulan
            </a>
            <a href="#data-sintetis" className="transition-colors hover:text-[#0B57D0]">
              Data Sintetis
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/masuk"
              className="inline-flex min-h-[40px] items-center justify-center rounded-full px-3.5 text-[13px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4] sm:px-4 sm:text-[14px]"
            >
              Masuk
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#1A73E8] px-4 text-[13px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#1557B0] sm:text-[14px]"
            >
              <span>Coba Demo</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 pt-8 pb-16 sm:px-6 lg:gap-24 lg:px-8 lg:pt-14 lg:pb-24">
        {/* 1. Interactive Hero Section */}
        <section
          aria-labelledby="landing-hero-heading"
          className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12"
        >
          {/* Left Copy & Dual Prominent CTAs */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0.01, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_GENTLE}
            className="flex min-w-0 flex-col gap-6 lg:col-span-7"
          >
            <div className="inline-flex w-fit max-w-full flex-wrap items-center gap-2 rounded-full border border-[#D3E3FD] bg-[#E8F0FE] px-3.5 py-1.5 text-[12px] font-medium leading-4 text-[#0B57D0]">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Tech League 2026 &bull; Agentic Era: Human-AI Collaboration
              </span>
            </div>

            <div className="flex flex-col gap-4">
              <h1
                id="landing-hero-heading"
                className="font-headline text-[32px] font-bold leading-[1.15] tracking-[-0.025em] text-[#1F1F1F] sm:text-[42px] lg:text-[48px] text-balance"
              >
                Pembukuan Agen AI dengan{" "}
                <span className="text-[#0B57D0]">Kendali Penuh Manusia</span>
              </h1>
              <p className="max-w-2xl text-[15px] leading-6 text-[#444746] sm:text-[17px] sm:leading-7 text-pretty">
                Ruang pembukuan SAK EMKM untuk UMKM dan KJA Indonesia.{" "}
                <strong className="font-semibold text-[#1F1F1F]">
                  Agen Pembukuan
                </strong>{" "}
                merapikan nota dan Mutasi Bank secara otonom, lalu berhenti di{" "}
                <strong className="font-semibold text-[#8A4F00]">
                  Gerbang Persetujuan
                </strong>{" "}
                sebelum angka masuk ke Buku Besar permanen.
              </p>
            </div>

            {/* Dual Prominent CTAs (preserving #17 testids) */}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/dashboard"
                data-testid="landing-sandbox-cta"
                className="drive-pill-shadow inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-6 text-[14px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#1557B0] sm:text-[15px]"
              >
                <span>Coba Demo Instan (Tanpa Login)</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>

              <div className="flex items-center gap-2.5">
                <Link
                  href="/masuk"
                  data-testid="landing-login-cta"
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full border border-[#747775] bg-[#FFFFFF] px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4] sm:flex-initial"
                >
                  <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Masuk</span>
                </Link>
                <Link
                  href="/daftar"
                  data-testid="landing-register-cta"
                  className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full border border-[#D3E3FD] bg-[#E8F0FE] px-5 text-[14px] font-semibold text-[#0B57D0] transition-colors hover:bg-[#D3E3FD] sm:flex-initial"
                >
                  <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Daftar</span>
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-[12px] font-medium text-[#444746]">
              {[
                "Sesi Sandbox Terisolasi",
                "SAK EMKM",
                "PPh Final 0,5% & PPN 11%",
                "Jejak Audit Permanen",
              ].map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3 py-1"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-[#137333]"
                    aria-hidden="true"
                  />
                  <span>{tag}</span>
                </span>
              ))}
            </div>
          </motion.div>

          {/* Right Interactive Arva Stage Card */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0.01, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ ...SPRING_GENTLE, delay: 0.08 }}
            className="lg:col-span-5"
          >
            <div className="relative overflow-hidden rounded-3xl border border-[#DADCE0] bg-[#FFFFFF] p-6 shadow-sm sm:p-7">
              <div
                aria-hidden="true"
                className="h-1.5 w-full rounded-full bg-gradient-to-r from-[#1A73E8] via-[#4285F4] to-[#F9AB00] mb-5"
              />

              {/* Subtle speech bubble */}
              <div
                aria-live="polite"
                className="relative rounded-2xl border border-[#D3E3FD] bg-[#E8F0FE]/70 px-4 py-3 text-[13px] leading-5 text-[#041E49]"
              >
                <p className="font-semibold text-[#0B57D0]">
                  Arva &bull; {ARVA_STATE_META[heroMood].label}
                </p>
                <p className="mt-0.5 text-[#1F1F1F]">{heroLine}</p>
              </div>

              {/* Interactive Arva 2D Avatar */}
              <div className="my-4 flex flex-col items-center justify-center">
                <button
                  type="button"
                  data-testid="landing-arva-hero-trigger"
                  onClick={handleArvaClick}
                  aria-label={`Interaksi dengan Arva (${ARVA_STATE_META[heroMood].label}). Klik untuk mengganti ekspresi`}
                  className="group relative flex items-center justify-center rounded-full bg-radial from-[#E8F0FE] via-[#F8F9FA] to-transparent p-3 transition-transform hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#0B57D0]"
                >
                  <ArvaAvatar
                    state={heroMood}
                    size={210}
                    interactive
                    className="h-[180px] w-[180px] sm:h-[210px] sm:w-[210px]"
                  />
                </button>
                <p className="text-[12px] font-medium text-[#5F6368]">
                  Arahkan kursor atau klik Arva untuk mencoba reaksi
                </p>
              </div>

              {/* Expression Switcher Chips */}
              <div className="flex flex-wrap justify-center gap-1.5">
                {HERO_MOODS.map((mood) => {
                  const active = heroMood === mood.state;
                  return (
                    <button
                      key={mood.state}
                      type="button"
                      onClick={() => {
                        setHeroMood(mood.state);
                        setHeroLine(mood.line);
                      }}
                      aria-pressed={active}
                      className={`inline-flex min-h-[34px] items-center rounded-full px-3 text-[12px] font-medium transition-colors ${
                        active
                          ? mood.state === "validating"
                            ? "border border-[#F9AB00] bg-[#FEF7E0] font-semibold text-[#8A4F00]"
                            : "bg-[#D3E3FD] font-semibold text-[#041E49]"
                          : "border border-[#DADCE0] bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
                      }`}
                    >
                      {mood.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </section>

        {/* 2. Animated 4-Stage Interactive Pipeline Showcase */}
        <section
          id="alur-kerja"
          data-testid="landing-pipeline-showcase"
          aria-labelledby="pipeline-heading"
          onMouseEnter={() => setCyclePaused(true)}
          onMouseLeave={() => setCyclePaused(false)}
          className="flex flex-col gap-6 rounded-3xl border border-[#DADCE0] bg-[#FFFFFF] p-5 sm:p-8"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#0B57D0]">
                Arsitektur Kolaborasi Manusia &amp; AI
              </span>
              <h2
                id="pipeline-heading"
                className="font-headline text-[22px] font-semibold leading-8 tracking-[-0.2px] text-[#1F1F1F] sm:text-[26px]"
              >
                Empat Tahap Menuju Laporan Keuangan Terpercaya
              </h2>
            </div>
            <p className="max-w-md text-[13px] leading-5 text-[#5F6368]">
              Pilih salah satu tahap untuk melihat cara Agen Pembukuan bekerja
              sama dengan akuntan tanpa mengorbankan integritas Buku Besar.
            </p>
          </div>

          {/* 4-Stage Cards + Animated Connectors */}
          <ol className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            {PIPELINE_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const isSelected = selectedStageIndex === idx;
              const isAmber = stage.tone === "amber";
              const isGreen = stage.tone === "green";

              const cardStyle = isSelected
                ? isAmber
                  ? "border-[#F9AB00] bg-[#FEF7E0]/75 ring-2 ring-[#F9AB00]/30"
                  : isGreen
                    ? "border-[#34A853] bg-[#E6F4EA]/75 ring-2 ring-[#34A853]/25"
                    : "border-[#1A73E8] bg-[#E8F0FE]/70 ring-2 ring-[#1A73E8]/25"
                : "border-[#DADCE0] bg-[#F8F9FA] hover:border-[#BDC1C6] hover:bg-[#FFFFFF]";

              const iconStyle = isAmber
                ? `bg-[#FEF7E0] text-[#8A4F00] border border-[#F9AB00]/60 ${
                    isSelected && !prefersReducedMotion ? "artha-amber-pulse" : ""
                  }`
                : isGreen
                  ? "bg-[#E6F4EA] text-[#137333] border border-[#34A853]/40"
                  : "bg-[#E8F0FE] text-[#0B57D0] border border-[#1A73E8]/25";

              return (
                <li key={stage.id} className="relative flex min-w-0 flex-col">
                  {/* Connector line on desktop between adjacent stages */}
                  {idx < PIPELINE_STAGES.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-9 -right-4 z-10 hidden h-[2px] w-4 overflow-hidden bg-[#DADCE0] lg:block"
                    >
                      {!prefersReducedMotion && (
                        <span
                          className={`artha-connector-flow block h-full w-full ${
                            idx === 1 ? "bg-[#F9AB00]" : "bg-[#1A73E8]"
                          }`}
                        />
                      )}
                    </span>
                  )}

                  <motion.button
                    type="button"
                    data-testid={`landing-stage-${stage.id}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectStage(idx)}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    transition={SPRING_SNAPPY}
                    className={`flex h-full min-h-[156px] w-full flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-colors ${cardStyle}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-metric text-[11px] font-semibold text-[#5F6368] tabular-nums">
                        TAHAP {stage.step}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span
                        className={`inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          isAmber
                            ? "bg-[#FEF7E0] text-[#8A4F00]"
                            : isGreen
                              ? "bg-[#E6F4EA] text-[#137333]"
                              : "bg-[#D3E3FD] text-[#041E49]"
                        }`}
                      >
                        {stage.badge}
                      </span>
                      <h3 className="font-headline text-[16px] font-semibold leading-6 text-[#1F1F1F]">
                        {stage.title}
                      </h3>
                      <p className="text-[12.5px] leading-[18px] text-[#444746]">
                        {stage.summary}
                      </p>
                    </div>
                  </motion.button>
                </li>
              );
            })}
          </ol>

          {/* Active Stage Detail Panel */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeStage.id}
              data-testid="landing-stage-detail"
              initial={prefersReducedMotion ? false : { opacity: 0.01, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={SPRING_SNAPPY}
              className={`grid grid-cols-1 items-center gap-6 rounded-2xl border p-5 sm:p-6 lg:grid-cols-12 ${
                activeStage.tone === "amber"
                  ? "border-[#F9AB00]/60 border-l-4 border-l-[#F9AB00] bg-[#FEF7E0]/45"
                  : activeStage.tone === "green"
                    ? "border-[#34A853]/40 border-l-4 border-l-[#34A853] bg-[#E6F4EA]/45"
                    : "border-[#D3E3FD] border-l-4 border-l-[#1A73E8] bg-[#F8F9FA]"
              }`}
            >
              <div className="flex flex-col gap-3 lg:col-span-9">
                <h3 className="font-headline text-[18px] font-semibold text-[#1F1F1F]">
                  {activeStage.detailTitle}
                </h3>
                <p className="text-[14px] leading-6 text-[#444746]">
                  {activeStage.detailDescription}
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeStage.highlights.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#DADCE0] bg-[#FFFFFF] px-3 py-1 text-[12px] font-medium text-[#1F1F1F]"
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-[#137333]"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
                <p className="inline-flex items-center gap-1.5 pt-1 text-[12px] font-semibold text-[#444746]">
                  <ShieldAlert
                    className={`h-4 w-4 shrink-0 ${
                      activeStage.tone === "amber"
                        ? "text-[#8A4F00]"
                        : "text-[#0B57D0]"
                    }`}
                    aria-hidden="true"
                  />
                  <span>{activeStage.guarantee}</span>
                </p>
              </div>

              <div className="flex flex-col items-center justify-center gap-2 lg:col-span-3">
                <div className="rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-3">
                  <ArvaAvatar
                    state={activeStage.arvaState}
                    size={112}
                    interactive={false}
                    className="h-24 w-24 sm:h-28 sm:w-28"
                  />
                </div>
                <span className="text-[12px] font-medium text-[#444746]">
                  {ARVA_STATE_META[activeStage.arvaState].label}
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>

        {/* 3. Feature Highlights Grid */}
        <section id="keunggulan" aria-labelledby="keunggulan-heading" className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold uppercase tracking-[0.5px] text-[#0B57D0]">
              Dirancang untuk Realitas UMKM &amp; KJA
            </span>
            <h2
              id="keunggulan-heading"
              className="font-headline text-[22px] font-semibold leading-8 tracking-[-0.2px] text-[#1F1F1F] sm:text-[26px]"
            >
              Ringkas, Terisolasi, dan Siap Diaudit
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.article
                  key={card.title}
                  initial={prefersReducedMotion ? false : { opacity: 0.01, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={VIEWPORT_ONCE}
                  transition={{ ...SPRING_GENTLE, delay: idx * 0.06 }}
                  className="flex flex-col gap-3 rounded-2xl border border-[#DADCE0] bg-[#FFFFFF] p-5 transition-colors hover:border-[#BDC1C6]"
                >
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.accent}`}
                    aria-hidden="true"
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="font-headline text-[16px] font-semibold leading-6 text-[#1F1F1F]">
                    {card.title}
                  </h3>
                  <p className="text-[13px] leading-5 text-[#444746]">
                    {card.description}
                  </p>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* 4. Transparent Synthetic-Data Notice & Final CTA */}
        <section
          id="data-sintetis"
          className="flex flex-col gap-6 rounded-3xl border border-[#F9AB00]/50 border-l-4 border-l-[#F9AB00] bg-[#FEF7E0]/60 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex max-w-2xl flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#8A4F00]">
              Transparansi Data Demo
            </span>
            <h2 className="font-headline text-[20px] font-semibold text-[#1F1F1F] sm:text-[22px]">
              Siap Mencoba Artha Sarva dalam Hitungan Detik?
            </h2>
            <p className="text-[13px] leading-5 text-[#444746] sm:text-[14px] sm:leading-6">
              Seluruh data UMKM pada <strong>Sesi Sandbox</strong> bersifat{" "}
              <strong className="font-semibold text-[#1F1F1F]">
                100% sintetis/fiktif
              </strong>{" "}
              (tanpa PII atau data keuangan nyata), terisolasi penuh antar
              pengunjung, dan kedaluwarsa otomatis setelah 24 jam tidak aktif.
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col">
            <Link
              href="/dashboard"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-6 text-[14px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#1557B0]"
            >
              <span>Mulai Sesi Sandbox</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>
            <Link
              href="/daftar"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#747775] bg-[#FFFFFF] px-6 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F3F4]"
            >
              <span>Buat Akun UMKM &amp; KJA</span>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DADCE0] bg-[#FFFFFF] py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-center text-[12px] text-[#5F6368] sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <div className="flex items-center gap-2.5">
            <ArthaSarvaLogo compact showWordmark={false} />
            <span>
              <strong className="font-semibold text-[#1F1F1F]">
                Artha Sarva
              </strong>{" "}
              &bull; Ruang Pembukuan Agen AI &amp; SAK EMKM
            </span>
          </div>
          <p>
            Tech League 2026 &bull; Tema: Agentic Era: Human-AI Collaboration in
            the Digital Economy
          </p>
        </div>
      </footer>
    </div>
  );
}
