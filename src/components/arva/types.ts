export const ARVA_STATES = [
  "greeting",
  "processing",
  "report_processing",
  "analyzing",
  "understanding",
  "presenting",
  "report_success",
  "success",
  "thanks",
  "alert",
  "validating",
  "sleeping",
] as const;

export type ArvaState = (typeof ARVA_STATES)[number];

export interface ArvaStateMeta {
  label: string;
  caption: string;
  badgeTone: "info" | "success" | "warning" | "error" | "neutral";
}

export const ARVA_STATE_META: Record<ArvaState, ArvaStateMeta> = {
  greeting: {
    label: "Halo! Arva Siap",
    caption: "Klik Arva kapan saja untuk tips SAK EMKM atau status pembukuan.",
    badgeTone: "info",
  },
  processing: {
    label: "Sedang Memproses",
    caption: "Arva sedang membantu merapikan dokumen dan menyusun draf.",
    badgeTone: "info",
  },
  report_processing: {
    label: "Memproses Laporan...",
    caption: "Menghitung angka dari Buku Besar yang sudah terposting.",
    badgeTone: "info",
  },
  analyzing: {
    label: "Sedang Menganalisis",
    caption: "Memeriksa pola transaksi, duplikasi, dan klasifikasi akun.",
    badgeTone: "info",
  },
  understanding: {
    label: "Memahami Data",
    caption: "Membaca rincian nota dan konteks perpajakan Entitas aktif.",
    badgeTone: "info",
  },
  presenting: {
    label: "Menampilkan Analisis",
    caption: "Ringkasan keuangan siap ditinjau secara jernih.",
    badgeTone: "info",
  },
  report_success: {
    label: "Laporan Berhasil",
    caption: "Neraca seimbang dan laporan SAK EMKM siap diunduh.",
    badgeTone: "success",
  },
  success: {
    label: "Sukses!",
    caption: "Langkah pembukuan berhasil diselesaikan dengan rapi.",
    badgeTone: "success",
  },
  thanks: {
    label: "Terima Kasih!",
    caption: "Keputusan Anda sudah dicatat aman ke dalam Jejak Audit.",
    badgeTone: "success",
  },
  alert: {
    label: "Ada Perhatian!",
    caption: "Ditemukan Anomali terbuka yang perlu diperiksa terlebih dahulu.",
    badgeTone: "error",
  },
  validating: {
    label: "Validasi Data",
    caption: "Ada pengajuan menunggu tinjauan di Gerbang Persetujuan.",
    badgeTone: "warning",
  },
  sleeping: {
    label: "Istirahat Dulu",
    caption: "Arva istirahat sebentar. Gerakkan kursor atau klik untuk membangunkan.",
    badgeTone: "neutral",
  },
};

export const ARVA_COACHING_TIPS: { title: string; body: string }[] = [
  {
    title: "Tip SAK EMKM",
    body: "Setiap Draf Jurnal wajib seimbang (Debit sama dengan Kredit) sebelum masuk ke Buku Besar.",
  },
  {
    title: "Kendali Manusia",
    body: "Agen Pembukuan tidak pernah memposting jurnal atau menutup buku tanpa persetujuan Anda di Gerbang Persetujuan.",
  },
  {
    title: "Jejak Audit Permanen",
    body: "Jurnal Terposting tidak bisa dihapus diam-diam. Gunakan Jurnal Koreksi agar riwayat usaha tetap akurat.",
  },
  {
    title: "Cek Batas Pajak UMKM",
    body: "Untuk Wajib Pajak Orang Pribadi Non-PKP, pantau omzet tahunan terhadap batas bebas pajak Rp500 juta.",
  },
  {
    title: "Rekonsiliasi Rutin",
    body: "Impor Mutasi Bank CSV atau XLSX secara berkala agar selisih kas langsung terdeteksi lebih awal.",
  },
];

export const ARVA_IDLE_SLEEP_MS = 45_000;

export function resolveBaselineArvaState(input: {
  pendingApprovalCount: number;
  openAnomalyCount: number;
  ambientOverride?: ArvaState | null;
}): ArvaState {
  if (input.pendingApprovalCount > 0) {
    return "validating";
  }
  if (input.openAnomalyCount > 0) {
    return "alert";
  }
  if (input.ambientOverride) {
    return input.ambientOverride;
  }
  return "greeting";
}
