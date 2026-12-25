# Artha Sarva: Desain UI/UX (Google Workspace Material Design 3)

Dokumen ini adalah spesifikasi desain tunggal untuk antarmuka web **Artha Sarva** yang telah diselaraskan dengan implementasi final **Classic Google Workspace Material Design 3** di codebase Next.js 15 + Tailwind CSS v4 (desktop `>= 1024px` dan mobile `< 1024px`).

---

## 1. Ringkasan & Tujuan Desain

### Produk
**Artha Sarva** adalah aplikasi pembukuan UMKM Indonesia berbasis Agen AI (**Agen Pembukuan**) yang patuh SAK EMKM dengan mekanisme **Gerbang Persetujuan** (*Human-in-the-Loop*, sesuai ADR-0001). Aplikasi berjalan dalam arsitektur **Dual-Mode** (sesuai ADR-0003): **Sesi Sandbox** instan terisolasi per pengunjung tanpa login (TTL 24 jam) serta akun produksi nyata (`/daftar` & `/masuk`) dengan atribusi aktor asli di **Gerbang Persetujuan** dan **Jejak Audit**. Sesi Sandbox menggunakan data sintetis untuk dua entitas contoh:

- **Warung Kopi Nusantara (Demo)**: Non-PKP, Wajib Pajak Orang Pribadi, skema PPh Final UMKM 0,5% (`PP 55/2022`).
- **CV Dagang Sejahtera Mandiri (Demo)**: PKP, Wajib Pajak Badan, skema PPN 11% Masukan/Keluaran (`PMK PPN`).

### Persona Pengguna
Pemilik dan admin keuangan UMKM di Indonesia yang terbiasa bekerja dengan **Microsoft Excel**, **Microsoft Word**, **Google Workspace (Gmail, Drive, Sheets)**, buku kas kertas, dan **WhatsApp**, serta bukan pengguna aplikasi akuntansi enterprise yang rumit.

### Prinsip Pengalaman Pengguna (UX)
1. **Akrab sejak detik pertama**: Mengikuti tata letak dan disiplin visual Google Workspace Material Design 3 (putih bersih, abu-abu sejuk, pill navigasi biru lembut, tabel lapang bergaya Google Sheets).
2. **Manusiawi dan menenangkan**: Tidak ada estetika terminal developer, tidak ada warna gelap yang mengintimidasi, tidak ada ikon robot/kilat/sparkle berlebihan.
3. **Istilah akurat, bahasa membumi**: Istilah resmi dari `GLOSSARY.md` / SAK EMKM tetap dipakai sebagai judul utama, didampingi satu baris kalimat penjelas Bahasa Indonesia sederhana di bawahnya.
4. **Kontrol manusia selalu jelas**: Setiap tindakan berisiko tinggi (posting jurnal, jurnal koreksi, tutup buku, finalisasi pajak) berhenti di **Gerbang Persetujuan** dengan penanda amber yang tegas dan tombol aksi yang tidak ambigu.

### Antislop Dials
- **ENERGY 2**: Tenang di area tabel dan angka keuangan, hidup dan ekspresif pada **Landing Page**, **Arva**, dan transisi alur **Agen Pembukuan**.
- **RHYTHM 2**: Hirarki jelas antara header, kartu ringkasan, area kerja utama, dan tabel.
- **MOTION 3**: *Expressive Purposeful Motion* (sesuai ADR-0004) berbasis `motion` (Framer Motion) dengan preset spring (`SPRING_SNAPPY`, `SPRING_GENTLE`, `SPRING_STAMP`), avatar interaktif **Arva** 12 state, visualizer pipeline beranimasi, serta kepatuhan penuh pada `prefers-reduced-motion: reduce`.

---

## 2. Keputusan Desain (Implementasi Final)

| Aspek | Keputusan Final |
|:---|:---|
| Arah Palet Warna | Warna logo utama Google dengan disiplin semantik Google Workspace: Biru sebagai aksi utama, Hijau/Kuning/Merah khusus untuk arti status |
| Gaya Visual M3 | Classic Google Workspace M3 (seperti Gmail, Google Drive, dan Google Sheets): lembaran putih `#FFFFFF` di atas kanvas `#F8F9FA`, garis batas halus `1px solid #DADCE0`, sudut bersih |
| Mode Tema | **Light Mode saja** untuk seluruh aplikasi (kontras tinggi, terang, konsisten seperti dokumen kerja; tanpa kelas `dark:` atau blok terminal gelap) |
| Struktur Shell Desktop (`>= 1024px`) | Gaya Google Drive/Gmail: top bar putih `64px` (logo pita `"A"`, switcher **Entitas**, badge pajak/wajib pajak, `+ Entitas Baru`, **Periode Akuntansi**, indikator `Data Demo Sintetis` / badge aktor akun + `Keluar`, *Reset Data Demo* khusus **Sesi Sandbox**) + rail kiri `264px` `#F8F9FA` dengan pill `+ Unggah Dokumen` dan 3 kelompok rute (*HARIAN*, *PEMBUKUAN*, *LAPORAN*) + **Arva** mengambang di kanan bawah membuka drawer **Percakapan Agen** |
| Struktur Shell Mobile (`< 1024px`) | Header ringkas sticky (`ArthaSarvaLogo`, pill **Entitas** membuka *Entity Switcher Bottom Sheet*, pill `Demo`, tombol overflow `more_vert`, sub-strip status) + bilah navigasi bawah M3 5-tab (*Beranda*, *Dokumen*, *Persetujuan*, *Buku*, *Laporan*) + `PembukuanSwitcher` (*Jurnal & Akun* vs *Rekonsiliasi*) + **Arva** mengambang di kiri bawah (tanpa menutupi FAB kanan bawah maupun bottom nav) |
| Halaman Publik & Auth | Landing Page `/` animatif (hero **Arva**, showcase 4 tahap pipeline, dual CTA ke `/dashboard` **Sesi Sandbox**, `/masuk`, `/daftar`, tanpa chrome workspace); halaman `/masuk` & `/daftar` ringan bertema Light Mode M3 |
| Tata Letak Dashboard | Action-first Calm Home: header entitas, 4 kartu ringkasan KPI (4 kolom desktop, grid `2x2` mobile), baris 3 kartu `Langkah Cepat` (`Unggah Nota`, `Cek Persetujuan`, `Lihat Laporan`), ringkasan `Daftar Akun` SAK EMKM, serta extended FAB `+ Unggah Nota` di mobile |
| Strategi Bahasa / Copywriting | Istilah formal `GLOSSARY.md` / SAK EMKM sebagai judul utama + 1 baris bantuan Bahasa Indonesia sederhana; selalu menggunakan istilah **Agen Pembukuan** secara konsisten (tanpa istilah generik atau nama agen lain) |
| Tata Letak `Dokumen & Agen` | Desktop 2 kolom tenang (`55% / 45%`): kiri zona unggah bergaya Google Drive + daftar dokumen expandable; kanan panel **Agen Pembukuan** bergaya Google Workspace dengan checklist bahasa awam, chip `OTONOM` / `GERBANG HITL`, dan banner jeda amber. Di mobile `< 1024px`, switcher tersegmentasi 2 opsi (*Dokumen Sumber* \| *Agen Pembukuan*) menjaga aliran NDJSON tetap aktif saat berpindah tab |
| Gaya & Kepadatan Tabel | Desktop: Airy Google Sheets (`#F1F3F4` header, tinggi baris nyaman, pemisah horizontal `#DADCE0`, kolom Rupiah rata kanan `Roboto` `tabular-nums`). Mobile `< 1024px`: **kartu bertumpuk (stacked cards)** tanpa scroll tabel horizontal di tampilan utama |
| Tata Letak `Gerbang Persetujuan` | Kartu persetujuan bertahap (step-by-step): kartu putih dengan garis aksen kiri `4px solid #F9AB00`, strip atas `#FEF7E0`, penjelasan dampak, pratinjau Debit/Kredit berstatus `Seimbang` (tabel mini di desktop, baris bertumpuk di mobile), tombol `Setujui & Posting`, `Ubah & Setujui` (khusus pengajuan jurnal), `Tolak` |
| Merek / Logo | Komponen SVG `ArthaSarvaLogo` (`src/components/ui/artha-sarva-logo.tsx`) berbentuk pita geometris biru huruf **`"A"`** bergradasi (`#1557B0` → `#1A73E8` → `#4285F4` / `#7BB3F7`) selaras dengan bahasa visual **Arva**, di samping wordmark `Artha Sarva` |
| Maskot / Persona Agen | **Arva** (`src/components/arva/*`): avatar SVG 2D interaktif murni (naga biru-putih dengan headphone dan medali emas **`$`**), 12 ekspresi state real-time, tracking mata/kepala kursor, loop napas/kedip/idle-sleep 45 detik, reaksi klik koin `$`, dan bubble micro-coaching |
| Percakapan Lintas Halaman | Drawer **Percakapan Agen** (`src/components/chat/agent-chat-drawer.tsx`) yang dibuka dari **Arva** di seluruh rute workspace (full-height bottom/side sheet di mobile dengan target sentuh `>= 48px`), mendukung multi-thread persisten, lampiran **Dokumen Sumber**, chip tool, dan kartu HITL inline |
| Tipografi & Ikon | `next/font/google` self-hosted: `Plus Jakarta Sans` (`400`–`700`) untuk UI/judul + `Roboto` (`400`–`600`) dengan `tabular-nums` untuk angka/kode/tabel; ikon outline `lucide-react` (nol CDN Google Fonts / Material Symbols eksternal) |
| Pola Modal & Bottom Sheet | Komponen `ResponsiveSheet` tunggal: dialog M3 terpusat (`rounded-[24px]`) di desktop `>= 1024px` dan bottom sheet (`rounded-t-[24px]`, drag handle `#BDC1C6` `32x4px`) di mobile `< 1024px` |

---

## 3. Sistem Warna & Token Material Design 3 (Light Mode)

Semua pasangan warna teks dan garis kontrol telah diverifikasi terhadap standar **WCAG 2.x AA** (minimal `4.5:1` untuk teks normal, minimal `3.0:1` untuk batas komponen UI non-teks) dan didefinisikan terpusat di `src/app/globals.css`.

### Aturan Disiplin Semantik
- **Google Blue**: Khusus untuk tombol aksi utama (`#1A73E8` / hover `#1557B0`), tautan dan tab garis bawah aktif (`#0B57D0`), fokus keyboard (`#0B57D0`), serta pill navigasi/kontrol aktif (`#D3E3FD` / `#041E49`).
- **Google Green**: Khusus untuk status seimbang (*Seimbang*, *Neraca Seimbang*), disetujui, terposting, cocok rekonsiliasi, akurasi OCR tinggi (`>= 75%`), dan periode *Terbuka*.
- **Google Yellow / Amber**: Khusus untuk **Gerbang Persetujuan** (HITL), antrean menunggu keputusan, akurasi OCR rendah (`< 75%`), peringatan anomali, status *Tutup Buku*, dan pemberitahuan data demo sintetis.
- **Google Red**: Khusus untuk error sistem, draf ditolak, jurnal tidak seimbang, selisih mutasi bank, dan anomali tingkat *Kritis*.
- **Batas keamanan warna logo**: `#4285F4` (`--color-logo-blue`) hanya boleh dipakai pada geometri SVG `ArthaSarvaLogo` (kontras `3.68:1` di atas putih, tidak lolos AA untuk teks kecil atau tombol). Untuk tombol utama gunakan `#1A73E8` (`4.51:1`) dengan hover `#1557B0`, dan untuk teks tautan/fokus gunakan `#0B57D0` (`6.39:1`). `#FBBC05` tidak boleh dipakai sebagai warna teks di atas latar terang; selalu pasangkan latar `#FEF7E0` dengan teks `#8A4F00` (`6.13:1`).

### Tabel Token CSS (`src/app/globals.css`) & Rasio Kontras

| Token CSS (`src/app/globals.css`) | Nilai Hex / Nilai | Penggunaan Utama | Rasio Kontras Terverifikasi / Catatan |
|:---|:---|:---|:---|
| `--color-primary` | `#1A73E8` | Tombol aksi utama filled (`--color-on-primary`: `#FFFFFF`) | Teks `#FFFFFF`: `4.51:1` (PASS) |
| `--color-primary-hover` | `#1557B0` | Status hover tombol aksi utama | Teks `#FFFFFF`: `6.45:1` (PASS) |
| `--color-primary-ink` | `#0B57D0` | Tautan teks, indikator tab garis bawah aktif, ring fokus | Di `#FFFFFF`: `6.39:1` (PASS) |
| `--color-primary-container` | `#D3E3FD` | Pill menu navigasi aktif & segmen aktif (`--color-on-primary-container`: `#041E49`) | Teks `#041E49`: `12.57:1` (PASS) |
| `--color-logo-blue` | `#4285F4` | Geometri ikon SVG `ArthaSarvaLogo` saja (bukan teks/tombol) | Khusus elemen logo non-teks |
| `--color-surface` | `#FFFFFF` | Top bar, kartu, sheet tabel, bottom nav, dialog & bottom sheet | Teks `#1F1F1F`: `16.48:1` (PASS) |
| `--color-surface-canvas` | `#F8F9FA` | Kanvas workspace, rail kiri desktop, strip inset & state diff | Teks `#1F1F1F`: `15.63:1` (PASS) |
| `--color-surface-hover` | `#F1F3F4` | Header tabel, chip netral, latar hover baris | Teks `#444746` / `#5F6368`: `5.47:1`+ (PASS) |
| `--color-on-surface` | `#1F1F1F` | Teks utama, angka KPI, judul halaman | `16.48:1` di `#FFFFFF`, `15.63:1` di `#F8F9FA` |
| `--color-on-surface-variant` | `#444746` | Teks sekunder, label nav, helper 1 baris | `9.29:1` di `#FFFFFF`, `8.81:1` di `#F8F9FA` |
| `--color-on-surface-muted` | `#5F6368` | Keterangan kecil, header kolom tabel, metadata sekunder | `6.05:1` di `#FFFFFF`, `5.74:1` di `#F8F9FA` |
| `--color-outline` | `#DADCE0` | Garis pemisah `1px` kartu, top bar, baris tabel | Dekoratif / hairline divider |
| `--color-outline-strong` | `#BDC1C6` | Border hover kartu interaktif, drag handle bottom sheet mobile | Non-teks / dekoratif |
| `--color-outline-input` | `#747775` | Garis batas input, select, tombol outlined, switcher | `4.53:1` di `#FFFFFF`, `4.30:1` di `#F8F9FA` (UI >= 3:1 PASS) |
| `--color-info-container` | `#E8F0FE` | Highlight pilihan ringan, callout info (`--color-on-info-container`: `#0B57D0`) | Teks `#0B57D0`: `5.57:1` (PASS) |
| `--color-success` | `#137333` | Teks/ikon status positif (`--color-success-container`: `#E6F4EA`, `--color-success-dot`: `#34A853`) | `5.24:1` di `#E6F4EA` (PASS) |
| `--color-warning` | `#8A4F00` | Teks HITL & peringatan (`--color-warning-container`: `#FEF7E0`, `--color-warning-accent`: `#F9AB00`, `--color-warning-dot`: `#FBBC05`) | `6.13:1` di `#FEF7E0` (PASS) |
| `--color-error` | `#C5221F` | Tombol destruktif / teks error (`--color-error-container`: `#FCE8E6`, `--color-on-error-container`: `#B3261E`, `--color-error-dot`: `#EA4335`) | `5.80:1` di `#FFFFFF`, `5.55:1` di `#FCE8E6` (PASS) |
| `--radius-dialog` | `24px` | Sudut dialog M3 desktop & sisi atas bottom sheet mobile | Konsisten dengan `ResponsiveSheet` |

---

## 4. Tipografi, Ikon, Bentuk & Gerakan

### Tipografi (Self-Hosted `next/font/google`)
Kedua font dimuat secara lokal teroptimasi via `next/font/google` di `src/app/layout.tsx` (tanpa tag `<link>` CDN Google Fonts eksternal):
- **UI & Judul (`Plus Jakarta Sans`, bobot `400`, `500`, `600`, `700`, variabel `--font-jakarta`)**:
  - Kelas semantik `.font-headline`, `.font-title`, `.font-body`, `.font-label` di `src/app/globals.css`.
  - Judul halaman (`H1`): `24px` (`20px` di mobile), `font-weight: 600` atau `700`, line-height `1.3`, tracking `-0.015em` (`-0.25px` desktop / `-0.1px` mobile), warna `#1F1F1F`.
  - Judul bagian / kartu (`H2` / `H3`): `16px` sampai `18px`, `font-weight: 600`, line-height `1.4`, warna `#1F1F1F`.
  - Label navigasi & tombol: `14px` (`12px`–`13px` pada segmen/tab ringkas mobile), `font-weight: 500`, warna kontekstual.
  - Helper 1 baris di bawah judul: `13px` atau `14px`, `font-weight: 400`, warna `#444746`.
  - Label kelompok sidebar & header tabel: `11px` sampai `12px`, `font-weight: 600`, tracking `0.5px` (uppercase untuk grup sidebar), warna `#5F6368`.
- **Angka, Tabel & Kode (`Roboto`, bobot `400`, `500`, `600`, variabel `--font-roboto` + `tabular-nums`)**:
  - Kelas `.font-metric` dan `.tabular-nums` menerapkan `font-variant-numeric: tabular-nums` wajib pada semua nominal Rupiah (`Rp 18.450.000`), tanggal, kode akun (`1-1100`), dan badge hitungan agar kolom sejajar vertikal seperti di Excel/Google Sheets.
  - Angka KPI utama: `16px`–`22px` (atau hingga `28px` pada hero metrik), `font-weight: 600`–`700`, `tabular-nums`, warna `#1F1F1F`.
  - Sel tabel: `13px`–`14px`, `font-weight: 400` (nominal total `600`), rata kanan untuk nilai Rupiah.

### Ikon & Logo
- **Ikon Outline `lucide-react` (Nol CDN Eksternal)**:
  - Seluruh ikon UI menggunakan `lucide-react` dengan gaya garis tipis yang tenang dan selalu dipasangkan dengan label Bahasa Indonesia (`aria-hidden="true"` bila dekoratif).
  - Dilarang menggunakan emoji, ikon robot kartun (`Bot`), kilat, sparkle (`Sparkles`), atau ikon terminal (`Terminal`). Gunakan ikon dokumen/pemeriksaan yang tenang seperti `FileText`, `BookOpen`, `ShieldCheck`, `FileCheck2`, `MessageSquare`, `Plus`, `Play`, dan `Upload`.
  - Tidak ada tag `<link>` eksternal menuju Google Fonts atau Google Material Symbols CDN di `src/app/layout.tsx`.
- **Logo Geometris `ArthaSarvaLogo` (`src/components/ui/artha-sarva-logo.tsx`)**:
  - Ikon SVG pita geometris biru huruf **`"A"`** berujung membulat dengan dua gradien biru (`#1557B0` / `#1A73E8` / `#4285F4` dan `#7BB3F7` / `#1A73E8`) plus lipatan bayangan simetris (`#1557B0` 18%).
  - Dipasangkan dengan wordmark `Artha Sarva` (`Plus Jakarta Sans`, `16px`, `font-semibold`, `#1F1F1F`) pada desktop/landing page atau mode ikon ringkas (`compact`, `showWordmark={false}`, `28px`) pada header mobile.
- **Avatar 2D Interaktif `Arva` (`src/components/arva/*`, ADR-0004)**:
  - Dibangun 100% dari SVG berlapis dan animasi `motion` (nol PNG sprite, Rive, atau WebGL). Mengenakan headphone dan medali emas bertanda **`$`** (`data-arva-symbol="$"`).
  - **12 State Ekspresi (`data-arva-state`):** `greeting` (*Halo! Arva Siap*), `processing` (*Sedang Memproses*), `report_processing` (*Memproses Laporan...*), `analyzing` (*Sedang Menganalisis*), `understanding` (*Memahami Data*), `presenting` (*Menampilkan Analisis*), `report_success` (*Laporan Berhasil*), `success` (*Sukses!*), `thanks` (*Terima Kasih!* dengan koin `$`), `alert` (*Ada Perhatian!*), `validating` (*Validasi Data*), dan `sleeping` (*Istirahat Dulu* setelah 45 detik tidak aktif).
  - Mendukung tracking mata/kepala mengikuti kursor (`arva-pupils`), napas/kedip otonom, bubble micro-coaching yang bisa ditutup lewat tombol atau `Escape`, serta klik untuk membuka **Percakapan Agen**.

### Bentuk, Garis & Elevasi (Keamanan Radius Tailwind v4)
- **Keamanan token radius**: Di Tailwind v4, jangan menimpa token `--radius-xl` secara global yang dapat mengecilkan `rounded-2xl` (`16px`) atau `rounded-3xl` (`24px`). Gunakan kelas utilitas eksplisit beserta `--radius-dialog: 24px`:
  - Kartu konten & sheet tabel: `rounded-xl` (`12px`) sampai `rounded-2xl` (`16px`).
  - Input, select, textarea: `rounded-lg` (`8px`).
  - Tombol aksi, chip status, pill navigasi aktif, switcher tersegmentasi, tombol `+ Unggah Dokumen`: `rounded-full` (`9999px`).
  - Dialog modal desktop: `lg:rounded-[24px]`.
  - Bottom sheet mobile: `rounded-t-[24px]` dengan drag handle terpusat `32x4px` (`w-8 h-1 rounded-full bg-[#BDC1C6]`).
  - Extended FAB mobile (`+ Unggah Nota`, `+ Buat Draf`): `rounded-2xl` (`16px`), tinggi minimal `56px`.
- **Garis & bayangan**:
  - Tampilan datar dan bersih: kartu dan sheet tabel memakai `1px solid #DADCE0` di atas kanvas `#F8F9FA` tanpa shadow tebal.
  - Utilitas shadow khusus di `src/app/globals.css`: `.drive-pill-shadow` untuk pill `+ Unggah Dokumen`, `.m3-dialog-shadow` untuk dialog/popover desktop, `.m3-sheet-shadow` untuk bottom sheet mobile, dan `.m3-fab-shadow` untuk FAB mobile.
- **Gerakan (`MOTION 3` — Expressive Purposeful Motion, ADR-0004)**:
  - Preset spring bersama di `src/components/motion/primitives.ts`: `SPRING_SNAPPY` (kontrol, tab, drawer, transisi cepat), `SPRING_GENTLE` (kartu masuk & stagger), `SPRING_STAMP` (stempel perayaan `TERPOSTING` pasca-persetujuan HITL), dan `VIEWPORT_ONCE` untuk animasi scroll-reveal pada Landing Page.
  - Utilitas CSS di `src/app/globals.css`: `.artha-shimmer` (loading skeleton), `.artha-amber-pulse` (cincin amber saat **Gerbang Persetujuan** menjeda eksekusi), dan `.artha-connector-flow` (aliran konektor pipeline agen).
  - Komponen gerak terfokus di `src/components/motion/`: `AnimatedNumber`, `AgentPipelineVisualizer`, `PostingCelebration`, dan utilitas stagger.
  - Aturan `@media (prefers-reduced-motion: reduce)` menonaktifkan seluruh durasi animasi CSS secara global serta menghentikan pointer tracking **Arva** (`data-arva-reduced-motion="true"`) sambil mempertahankan pose yang jelas.

---

## 5. Arsitektur Shell & Navigasi (`src/components/app-shell.tsx`)

### A. Desktop (`>= 1024px`)

#### Top Bar (`64px`, `#FFFFFF`, border bawah `1px solid #DADCE0`)
- **Kiri**: `ArthaSarvaLogo` (ikon buku kas 4-titik + wordmark `Artha Sarva`) yang menautkan ke `/`.
- **Tengah**:
  - Pemilih **Entitas Aktif** (`<select data-testid="entity-switcher">` bergaya clean rounded `8px` dengan border `#DADCE0`, latar `#F8F9FA`, menampilkan entitas live seperti `Warung Kopi Nusantara (Demo)` atau `CV Dagang Sejahtera Mandiri (Demo)`).
  - Badge ringkas status entitas aktif (`StatusBadge`): `Non-PKP` (hijau lembut) atau `PKP` (biru lembut) melalui `data-testid="active-entity-tax-badge"`, diikuti chip `Orang Pribadi` atau `Badan`.
  - Tombol `+ Entitas Baru` (`data-testid="open-create-entity-button"`, teks `#0B57D0`).
- **Kanan**:
  - Pill **Periode Akuntansi** aktif (`<span data-testid="active-period-label">` di dalam pill hijau `#E6F4EA`/`#137333` untuk `Terbuka` atau amber `#FEF7E0`/`#8A4F00` untuk `Tutup Buku`).
  - Indikator ringkas `Data Demo Sintetis` (`data-testid="synthetic-data-banner"`, pill amber `#FEF7E0`/`#8A4F00` dengan titik `#F9AB00`) yang membuka **Popover Penafian** (`data-testid="synthetic-data-popover"`) berisi label `Mode Demo Instan` dan kalimat `"Seluruh data UMKM bersifat 100% sintetis/fiktif (tanpa PII atau data keuangan nyata)."`.
  - Tombol outlined `Reset Data Demo` (`data-testid="reset-demo-button"`).

#### Rail Navigasi Kiri (`264px`, `#F8F9FA`, border kanan `1px solid #DADCE0`)
- **Tombol Utama Atas (gaya "+ New" Google Drive)**:
  - Pill putih elevated (`data-testid="sidebar-upload-cta"`, `min-h-[48px] rounded-full bg-[#FFFFFF] drive-pill-shadow`) dengan ikon `+` `#1A73E8` dan label `Unggah Dokumen`. Menavigasi ke `/dokumen-agen?focus=upload` sekaligus memancarkan custom event `artha-sarva:focus-upload` agar fokus langsung berpindah ke `document-dropzone` meskipun pengguna sudah berada di `/dokumen-agen`.
- **Navigasi 6 Layar dalam 3 Kelompok Tahap Kerja**:
  1. **HARIAN**
     - `Dashboard` (`/`)
     - `Dokumen & Agen` (`/dokumen-agen`)
     - `Gerbang Persetujuan` (`/gerbang-persetujuan`) dengan pill hitungan amber `data-testid="approval-gate-badge"` (`#FEF7E0` / `#8A4F00` saat antrean `> 0`, netral `#F1F3F4` saat `0`).
  2. **PEMBUKUAN**
     - `Jurnal & Buku Besar` (`/jurnal-buku-besar`)
     - `Rekonsiliasi & Anomali` (`/rekonsiliasi-anomali`)
  3. **LAPORAN**
     - `Laporan & Pajak` (`/laporan-pajak`) dengan sublabel `+ Jejak Audit`.
- **Status Aktif**: Pill penuh (`rounded-full`) berlatar `#D3E3FD` dengan teks dan ikon `#041E49` (`font-semibold`). Item tidak aktif berteks `#444746` dengan ikon `#5F6368`, hover `#F1F3F4`.

### B. Mobile (`< 1024px`)

Di viewport mobile (`< 1024px`, diuji pada `390x844`), Artha Sarva tidak memakai drawer hamburger samping. Navigasi menggunakan pola aplikasi Google Workspace mobile modern dengan header ringkas sticky, bottom sheet, dan bilah navigasi bawah 5-tab:

#### Header Ringkas Sticky (`data-testid="mobile-header"`)
- **Baris Utama (`min-h-[64px]`, `#FFFFFF`)**:
  - **Kiri**: `ArthaSarvaLogo` ringkas (`showWordmark={false} compact`) + tombol pill **Entitas** (`data-testid="mobile-entity-switcher-trigger"`, `min-h-[48px]`, nama entitas memakai `min-w-0 truncate` agar nama panjang tidak pernah meluap di lebar `390px`) yang membuka **Entity Switcher Bottom Sheet** (`MobileEntitySheet`, `data-testid="mobile-entity-sheet"`). Di dalam sheet terdapat daftar seluruh Entitas live dari DB beserta chip pajak/wajib pajak dan tanda centang aktif, serta tombol penuh `+ Entitas Baru` (`data-testid="mobile-open-create-entity-button"`) yang **menutup `MobileEntitySheet` terlebih dahulu** sebelum membuka `CreateEntityModal` agar tidak terjadi tumpukan dua `role="dialog"`.
  - **Kanan**: Pill ringkas `Demo` (`data-testid="mobile-demo-pill"`, `#FEF7E0`/`#8A4F00`) yang membuka `synthetic-data-popover`, serta tombol overflow `more_vert` `48x48px` (`data-testid="mobile-overflow-button"`) yang membuka menu aksesibel (`data-testid="mobile-overflow-menu"`) berisi pemberitahuan penuh `Mode Demo Instan` (`100% sintetis/fiktif`) dan tombol `Reset Data Demo` (`data-testid="mobile-reset-demo-button"`). Baik `synthetic-data-popover` maupun `mobile-overflow-menu` mendukung penutupan lewat tombol `Escape`, klik di luar area header, dan perpindahan rute.
- **Sub-strip Status (`#F8F9FA`, border atas tipis)**: Menampilkan ringkasan `${taxStatus} • ${periodLabel} • ${periodStatus}` di kiri dan indikator hijau `Aktif` di kanan.

#### Bilah Navigasi Bawah M3 5-Tab (`data-testid="mobile-bottom-nav"`)
Menempel tetap di bawah layar (`fixed bottom-0 inset-x-0 h-[80px] bg-[#FFFFFF] border-t border-[#DADCE0]`, dengan `pb-[env(safe-area-inset-bottom)]`), seluruh item memenuhi target sentuh `>= 48px` dan indikator pill aktif `#D3E3FD` / `#041E49`:
1. **Beranda** (`/`, `data-testid="mobile-nav-beranda"`)
2. **Dokumen** (`/dokumen-agen`, `data-testid="mobile-nav-dokumen"`)
3. **Persetujuan** (`/gerbang-persetujuan`, `data-testid="mobile-nav-persetujuan"`, dilengkapi badge antrean `data-testid="mobile-approval-gate-badge"`)
4. **Buku** (`/jurnal-buku-besar`, aktif baik saat membuka `/jurnal-buku-besar` maupun `/rekonsiliasi-anomali`, `data-testid="mobile-nav-buku"`)
5. **Laporan** (`/laporan-pajak`, `data-testid="mobile-nav-laporan"`)

#### Ruang Kosong Bawah Konten (`<main>`)
- `<main>` menerapkan `pb-28 lg:pb-8` sebagai batas aman bawaan agar bilah navigasi bawah `80px` tidak menutupi konten.
- Halaman dengan extended FAB di posisi `bottom-24` (`/` dan `/jurnal-buku-besar`) menambahkan `pb-36 lg:pb-8` agar kartu dan tombol terbawah tetap terbaca dan dapat diklik tanpa halangan.

#### Strip Pemberitahuan Aksi (`workspace-notice`)
Tepat di bawah header bila ada notifikasi status (`role="status" data-testid="workspace-notice"`), tampil sebagai bar ringkas `#E6F4EA` / `#137333` dengan tombol `Tutup`.

---

## 6. Cetak Biru 6 Layar & Komponen Responsif

Semua konten, tombol, dan status di bawah ini selaras langsung dengan rute dan data API/DB live Artha Sarva (tidak ada data mock statis).

### Layar 0: Landing Page Publik (`/`) & Auth (`/masuk`, `/daftar`)
- **Tujuan**: Memperkenalkan produk dalam hitungan detik dengan **MOTION 3** dan memberi dua jalur masuk yang jelas sesuai **ADR-0003**.
- **Landing Page (`/`, `src/components/landing/landing-page.tsx`)**:
  - Bebas dari chrome workspace (`entity-switcher` tidak dirender). Header memuat `ArthaSarvaLogo` pita `"A"` serta CTA `Masuk` (`landing-login-cta`) dan `Daftar` (`landing-register-cta`).
  - Hero interaktif menampilkan **Arva** (`landing-arva-hero-trigger`, tracking kursor & medali `$`) serta tombol utama `Coba Sesi Sandbox` (`landing-sandbox-cta` menuju `/dashboard`).
  - Showcase pipeline 4 tahap interaktif (`landing-pipeline-showcase`): *Dokumen Sumber*, *Agen Pembukuan* (13 tool otonom), *Gerbang Persetujuan* (jeda wajib HITL), dan *Laporan & Pajak*; setiap klik mengubah detail panel (`landing-stage-detail`) sekaligus ekspresi `data-arva-state` pada **Arva**.
- **Halaman Auth (`/masuk`, `/daftar`)**: Formulir Light Mode M3 bersih dengan label Bahasa Indonesia, peran `Pemilik UMKM` / `Akuntan KJA`, dan validasi inline.

### Layar 1: Dashboard / Beranda (`/dashboard`)
- **Tujuan**: Memberi gambaran kondisi usaha yang tenang dalam 5 detik dan mengarahkan langkah berikutnya.
- **Header Entitas**: Label kecil `Dashboard Entitas` (`#0B57D0`), judul `active-entity-heading`, helper 1 baris berisi `businessType`, status pajak (`Non-PKP (PPh Final UMKM 0,5%)` atau `Pengusaha Kena Pajak (PKP)`), dan `NPWP Sintetis` dari entitas aktif.
- **Baris 4 Kartu KPI** (grid `4` kolom desktop, grid kompak `2x2` di mobile `< 1024px`; lembaran putih `#FFFFFF`, border `#DADCE0`, sudut `12px`):
  1. `Akun Kas & Bank` (ikon `Wallet` `#1A73E8`, nominal Rupiah `tabular-nums`, jumlah & daftar kode akun aktif).
  2. `Gerbang Persetujuan` (ikon `ShieldCheck` `#8A4F00`, angka antrean tertunda `dashboard-pending-approvals`, status amber `Menunggu persetujuan Anda` atau `Tidak ada pengajuan tertunda`, tautan langsung ke `/gerbang-persetujuan`).
  3. `Anomali Terbuka` (ikon `AlertTriangle`, angka anomali `dashboard-open-anomalies`, status merah `Perlu tinjauan & tindak lanjut` atau `Belum ada risiko terdeteksi`, tautan ke `/rekonsiliasi-anomali`).
  4. `Periode Akuntansi` (ikon `Calendar`, label periode aktif `dashboard-period-status`, pill status `Terbuka` atau `Tutup Buku`).
- **Baris `Langkah Cepat` (`dashboard-quick-actions`)**:
  - **Desktop**: 3 kartu aksi setara (`Unggah Nota` -> `/dokumen-agen`, `Cek Persetujuan` dengan jumlah antrean live -> `/gerbang-persetujuan`, `Lihat Laporan` -> `/laporan-pajak`).
  - **Mobile**: Daftar aksi bertumpuk yang ringkas dengan target sentuh `>= 48px`.
- **Kartu `Ringkasan Daftar Akun SAK EMKM`**: Total akun aktif (`dashboard-account-count`), tautan ke `/jurnal-buku-besar`, serta 5 kategori (`Aset`, `Liabilitas`, `Ekuitas`, `Pendapatan`, `Beban`) dalam 5 kotak desktop atau deretan chip horizontal mobile yang dapat digulir.
- **FAB Mobile**: Tombol mengambang `+ Unggah Nota` (`data-testid="mobile-upload-fab"`, `rounded-2xl min-h-[56px] bottom-24 right-4`) menuju `/dokumen-agen?focus=upload`.

### Layar 2: Dokumen & Agen (`/dokumen-agen`)
- **Tujuan**: Mengunggah nota/faktur/mutasi bank dan memantau **Agen Pembukuan** tanpa nuansa terminal teknis.
- **Header**: Judul `Dokumen & Agen`, ringkasan entitas aktif + instruksi penggunaan **Agen Pembukuan**, serta tautan pill `Gerbang Persetujuan` dengan jumlah antrean.
- **Switcher Mobile `< 1024px` (`mobile-doc-agent-tabs`)**:
  - Segmented switcher 2 opsi: `Dokumen Sumber (N)` (`mobile-tab-dokumen`) dan `Agen Pembukuan` (`mobile-tab-agen`).
  - Perpindahan tab mengatur visibilitas via CSS (`hidden lg:flex` vs `flex`), **bukan unmount komponen**, sehingga aliran NDJSON **Agen Pembukuan** tetap berjalan mulus saat pengguna berpindah tab di mobile.
- **Tata Letak 2 Kolom Desktop (`55% / 45%`, `lg:grid-cols-[11fr_9fr]`)**:
  - **Kolom Kiri (`Dokumen Sumber`, gaya Google Drive)**:
    - Kartu unggah dengan area dropzone bergaris putus (`data-testid="document-dropzone"`, `tabIndex={-1}`, fokus ring `#0B57D0`, fokus otomatis via `focus=upload` atau event `artha-sarva:focus-upload`), dukungan drag-and-drop & file picker (`document-file-input`), pemilih jenis dokumen (`Nota Belanja`, `Faktur Pemasok`, `Bukti Transfer WA`, `Mutasi Bank`, `Dokumen Lain`), tombol utama `Unggah Dokumen`, dan tombol `Muat Sampel Nota & Mutasi BCA` (`sample-kit-button`).
    - Daftar `Dokumen Sumber` (`document-row`) yang menampilkan nama file, chip jenis dokumen, badge akurasi (`>= 75%` hijau, `< 75%` amber), pemasok, tanggal, dan nominal total `tabular-nums`, serta tombol ekspansi (`document-expand-toggle`) untuk membuka detail OCR per kolom, item baris, indikasi pajak, dan aksi *Buat Draf Jurnal* / *Ajukan ke Gerbang Persetujuan*.
  - **Kolom Kanan (`Agen Pembukuan`, `src/components/agent-panel.tsx`, `data-testid="agent-panel"`)**:
    - Header: ikon `FileText` tenang, judul `Agen Pembukuan`, badge `13 Tool Otonom • 4 Gerbang HITL`, serta tautan sinkronisasi ke **Percakapan Agen** (`agent-panel-chat-sync`, `open-chat-from-agent-panel`).
    - Komponen `AgentPipelineVisualizer` (`agent-pipeline-visualizer`) yang menampilkan cincin denyut amber (`agent-pipeline-hitl-pulse`) saat berhenti di **Gerbang Persetujuan**.
    - Tombol satu klik `Jalankan Alur Agen` (`run-agent-workflow-button`).
    - Command bar Bahasa Indonesia (`agent-command-input` + `agent-command-submit`, kirim dengan `Enter` tanpa `Shift`) dan 3 chip saran klik cepat.
    - Panel progres (`agent-trace-panel`) berisi daftar checklist tenang mode terang (`agent-trace-step`) yang memadukan penjelasan Bahasa Indonesia dengan chip nama tool (`create_draft_journal`, `request_post_journals`, dll.), chip verifikasi `OTONOM` / `GERBANG HITL`, serta durasi eksekusi (nol styling terminal gelap).
    - **Banner Jeda Amber (`agent-approval-pause`)**: Latar `#FEF7E0`, border kiri `4px solid #F9AB00`, menjelaskan bahwa **Agen Pembukuan** berhenti demi keamanan manusia dengan tautan langsung ke `/gerbang-persetujuan`, disertai riwayat proses terbaru.

### Layar 3: Jurnal & Buku Besar (`/jurnal-buku-besar`)
- **Tujuan**: Menelusuri **Jurnal Terposting** yang imutabel, mengelola **Draf Jurnal**, melihat **Daftar Akun** SAK EMKM, serta mengajukan tutup buku atau jurnal koreksi.
- **Dekomposisi Modul**: Dipecah menjadi komponen terfokus di `src/components/ledger/`: `posted-ledger-table.tsx`, `draft-journals-panel.tsx`, `chart-of-accounts-section.tsx`, dan `journal-modals.tsx`.
- **Navigasi & Header**:
  - **Mobile `< 1024px`**: Di paling atas tampil `PembukuanSwitcher` (`src/components/pembukuan-switcher.tsx`, `data-testid="mobile-pembukuan-switcher"`) yang menautkan `Jurnal & Akun` (`/jurnal-buku-besar`) dan `Rekonsiliasi (N)` (`/rekonsiliasi-anomali`, membaca `openAnomalyCount` langsung dari `useEntityWorkspace()`). Di bawah header tampil 3 sub-tab pill: `Jurnal Terposting`, `Draf Jurnal (N)`, dan `Daftar Akun (N)`, plus extended FAB `+ Buat Draf` (`mobile-new-draft-fab`, tersembunyi jika periode sudah *Tutup Buku*).
  - **Desktop `>= 1024px`**: Header dengan badge status periode (`period-status-badge`), tombol `Ajukan Tutup Buku` (`request-close-period-button`), tombol `+ Buat Draf Jurnal` (`new-draft-journal-button`), dan tab garis bawah M3 (`Buku Besar & Daftar Akun` \| `Draf Jurnal (N)`).
- **Bagian 1 (`Jurnal Terposting`, `posted-ledger-section`)**:
  - Pencarian real-time (`ledger-search-input`).
  - **Desktop**: Tabel terpadu bergaya Google Sheets yang mengelompokkan 2+ baris Debit/Kredit (termasuk baris PPN untuk PKP), badge `Terposting` (immutability lock), dan tombol `Jurnal Koreksi` (`posted-journal-card`).
  - **Mobile**: Kartu bertumpuk (`mobile-posted-journal-card`) dengan rincian akun dan nominal `tabular-nums` tanpa scroll horizontal.
- **Bagian 2 (`Draf Jurnal`, `draft-journals-section`)**:
  - Kartu `draft-journal-card` responsif dengan tombol `Ubah`, `Hapus`, dan `Ajukan ke Gerbang Persetujuan` (`submit-draft-approval-button`).
- **Bagian 3 (`Daftar Akun SAK EMKM`, `coa-table`)**:
  - Chip filter kategori (`Semua`, `Aset`, `Liabilitas`, `Ekuitas`, `Pendapatan`, `Beban`) di atas tabel desktop / kartu mobile status `Aktif`.
- **Dialog & Sheet M3 (`journal-modals.tsx`)**:
  - *Buat / Ubah Draf Jurnal* (`draft-journal-form`), *Ajukan Jurnal Koreksi* (`correction-journal-form`), dan *Ajukan Tutup Buku* (`close-period-form`) menggunakan `ResponsiveSheet` dengan indikator keseimbangan langsung `Seimbang` (`Debit = Kredit`).

### Layar 4: Rekonsiliasi & Anomali (`/rekonsiliasi-anomali`)
- **Tujuan**: Mencocokkan **Mutasi Bank** (CSV/XLSX) dengan pembukuan serta meninjau **Anomali** secara tenang.
- **Navigasi Mobile**: Menampilkan `PembukuanSwitcher` (`Rekonsiliasi (N)` aktif) di bagian atas.
- **Ringkasan 4 Kartu KPI Semantik** (4 kolom desktop, `2x2` mobile): `Cocok` (`recon-matched-count`), `Selisih` (`recon-mismatched-count`), `Belum Tercatat` (`recon-unmatched-count`), dan `Anomali Terbuka` (`recon-anomaly-count`).
- **Toolbar Impor & Aksi Responsif**: Satu formulir terpadu untuk impor file CSV/XLSX (`bank-import-input`, `bank-import-submit`), tombol `Deteksi Anomali` (`detect-anomalies-button`), dan `Jalankan Rekonsiliasi` (`run-reconciliation-button`) yang menyegarkan konteks agar hitungan `Rekonsiliasi (N)` tetap sinkron.
- **Bagian `Mutasi Bank` (`bank-mutations-section`)**:
  - **Desktop**: Tabel bergaya Google Sheets dengan nominal `+` / `-` `tabular-nums` rata kanan, status semantik, dan catatan pencocokan.
  - **Mobile**: Kartu bertumpuk yang menampilkan tanggal, keterangan, nominal, chip status, dan catatan tanpa scroll horizontal.
- **Bagian `Daftar Anomali` (`anomaly-card`)**:
  - Kartu beraksen garis kiri sesuai keparahan (`Kritis` merah, `Peringatan` amber, `Info` biru), pill kelas anomali, penjelasan Bahasa Indonesia, dan tombol `Ajukan Koreksi ke Gerbang Persetujuan` (`propose-correction-button`, `min-h-[48px]` penuh lebar di mobile).

### Layar 5: Gerbang Persetujuan (`/gerbang-persetujuan`)
- **Tujuan**: Pusat kendali manusia (*Human-in-the-Loop*) tempat pemilik/akuntan meninjau, mengedit, menyetujui, atau menolak setiap usulan **Agen Pembukuan** maupun pengguna.
- **Tab Garis Bawah M3**: `Menunggu Persetujuan (N)` (`approval-tab-pending`) dan `Riwayat Keputusan (N)` (`approval-tab-history`).
- **Kartu Persetujuan Bertahap (`approval-request-card`)**:
  - Kartu putih `#FFFFFF` dengan garis kiri `4px solid #F9AB00` dan strip header `#FEF7E0`, chip jenis pengajuan (`Posting Draf Jurnal`, `Posting Jurnal Koreksi`, `Tutup Buku Periode Akuntansi`, `Finalisasi Ringkasan Pajak`), pengaju, dan alasan (*rationale*).
  - **Pratinjau Rincian Debit & Kredit**: Tabel mini Google Sheets dengan footer `Seimbang` di desktop dan baris bertumpuk rapi di mobile (ditambah callout dampak tutup buku / finalisasi pajak untuk pengajuan non-jurnal).
  - **Tombol Keputusan**:
    - `Tolak` (`reject-approval-button`): membuka input alasan wajib dan tombol `confirm-reject-button` untuk dicatat ke **Jejak Audit**.
    - `Ubah & Setujui` (`edit-approve-button`): tampil **hanya** bila `req.journalEntry` tersedia (tidak pernah muncul pada `CLOSE_PERIOD` atau `FINALIZE_TAX_SUMMARY`, sesuai `CODING_STANDARDS.md`), membuka editor baris inline responsif (`min-h-[48px]` di mobile) dengan cek keseimbangan live.
    - `Setujui & Posting` (`approve-button`): tombol aksi utama `#1A73E8`, seluruh tombol memenuhi tinggi sentuh `48px` di mobile tanpa tertimpa FAB.

### Layar 6: Laporan & Pajak (`/laporan-pajak`)
- **Tujuan**: Menyajikan **Laporan Keuangan** SAK EMKM, kalkulasi **Ringkasan Pajak**, pencarian referensi regulasi, dan **Jejak Audit** imutabel.
- **Dekomposisi Modul**: Dipecah menjadi subkomponen di `src/components/reports/`: `financial-statements-section.tsx`, `tax-summary-section.tsx`, `regulation-search-section.tsx`, `audit-log-section.tsx`, dan `export-sheet.tsx`.
- **Pemilih Periode & Ekspor**:
  - Satu `<select data-testid="period-selector">` responsif.
  - **Desktop**: Toolbar ekspor penuh di atas laporan (`export-pdf-financial`, `export-pdf-tax`, `export-csv-ledger`, `export-csv-income`, `export-csv-balance`, `export-csv-tax`).
  - **Mobile `< 1024px`**: Tombol `Unduh PDF / CSV` (`mobile-export-sheet-trigger`) membuka `MobileExportSheet` (`ResponsiveSheet`, `data-testid="mobile-export-sheet"`) berisi seluruh 2 unduhan PDF (`mobile-export-pdf-financial`, `mobile-export-pdf-tax`) dan 4 unduhan CSV (`mobile-export-csv-*`) dengan target sentuh `>= 48px`.
- **Navigasi 4 Tab Mobile (`< 1024px`)**: Tab garis bawah M3 yang dapat digulir (*Keuangan*, *Pajak*, *Regulasi*, *Jejak Audit*). Penggantian tab memakai CSS (`hidden lg:block` saat tidak aktif di mobile) sehingga seluruh 4 bagian tetap tampil serentak sebagai instance DOM tunggal di desktop `>= 1024px`.
- **4 Bagian Utama**:
  1. `Laporan Keuangan SAK EMKM`: Kartu **Laporan Laba Rugi** (`income-statement-section`) dan **Laporan Posisi Keuangan (Neraca)** (`balance-sheet-section`, dengan badge `neraca-balance-badge` `Neraca Seimbang` atau selisih).
  2. `Ringkasan Pajak` (`tax-summary-section`): Menampilkan rezim Non-PKP (PPh Final 0,5% `PP 55/2022` + pemantauan batas Rp 500 juta/tahun WP Orang Pribadi) atau PKP (PPN Keluaran vs PPN Masukan 11%), sitasi regulasi (`tax-citation-link`), dan tombol `Ajukan Finalisasi Pajak` (`request-finalize-tax-button`).
  3. `Referensi Regulasi Pajak` (`regulation-search-section`): Pencarian kata kunci (`regulation-search-input`) dan 4 chip filter kategori (`PP 55/2022`, `UU HPP`, `PMK PPN`, `SAK EMKM`, `data-testid="regulation-category-chip"`, `aria-pressed`, dapat diklik ulang untuk kembali menampilkan semua regulasi).
  4. `Jejak Audit` (`audit-log-section`): Tabel baca-saja berlabel `Terkunci Permanen` di desktop (`audit-log-row`) dan kartu bertumpuk di mobile (`mobile-audit-log-row`), lengkap dengan tombol `Lihat State` yang menampilkan diff BEFORE/AFTER di panel `#F8F9FA` mode terang (tanpa blok terminal gelap).

### Komponen Lintas Halaman: Percakapan Agen (`src/components/chat/agent-chat-drawer.tsx`)
- **Pemicu**: Klik **Arva** (`arva-companion-trigger`) dari rute workspace mana pun atau tombol di `AgentPanel` `/dokumen-agen`.
- **Struktur Drawer (`agent-chat-drawer`)**:
  - Desktop `>= 1024px`: Drawer kanan ramping dengan header berisi avatar **Arva**, pil konteks rute aktif (`chat-context-pill`), pemilih thread (`chat-thread-select`), tombol `+ Percakapan Baru` (`chat-new-thread-button`), dan tombol tutup (`chat-drawer-close`).
  - Mobile `< 1024px`: Sheet penuh layar (`>= 390px` lebar, `>= 800px` tinggi) dengan seluruh tombol kontrol memenuhi target sentuh `>= 48x48px`.
- **Kemampuan Interaktif**: Multi-turn persisten PostgreSQL lintas navigasi/reload, composer lampiran **Dokumen Sumber** (`chat-file-input`, `chat-composer-attachments`, `chat-attachment-preview`), chip pemanggilan tool collapsible (`chat-tool-chips`, `chat-tool-chips-toggle`, label `OTONOM` / `GERBANG HITL`), serta kartu **Gerbang Persetujuan** inline (`chat-approval-card`, `chat-approve-button`, `chat-reject-button`, validasi alasan minimal 3 karakter).

### Komponen Pendukung Produksi
- **Pratinjau Dokumen Sumber (`src/components/documents/document-preview-modal.tsx`)**: Modal pratinjau inline aman (gambar/PDF dengan `X-Content-Type-Options: nosniff` dan `Content-Disposition: inline`) dari `/dokumen-agen` maupun tampilan berdampingan bersama baris jurnal di `/gerbang-persetujuan`.
- **Periode Akuntansi & Daftar Akun Kustom (`src/components/ledger/period-account-modals.tsx`)**: `ResponsiveSheet` untuk membuat **Periode Akuntansi** baru (dengan deteksi tumpang tindih) dan kode **Daftar Akun** kustom (validasi duplikasi) yang langsung muncul di formulir **Draf Jurnal**.
- **Pemulihan Error Ramah Arva (`src/components/ui/arva-recovery-view.tsx`)**: Digunakan oleh error boundary dan `not-found` agar pesan error tetap tenang dalam Light Mode M3.

### Pola `ResponsiveSheet`: Modal Desktop & Bottom Sheet Mobile (`src/components/ui/responsive-sheet.tsx`)
Digunakan bersama oleh `CreateEntityModal`, `MobileEntitySheet`, `DraftJournalSheet`, `CorrectionJournalSheet`, `ClosePeriodSheet`, dan `MobileExportSheet`:
- Merender **satu** kontainer `role="dialog" aria-modal="true"` dengan backdrop `bg-[#1F1F1F]/45`.
- **Desktop `>= 1024px`**: Dialog M3 terpusat (`lg:items-center lg:rounded-[24px] m3-dialog-shadow`), batas lebar sesuai kebutuhan (mis. `max-w-[460px]` untuk *Tambah Entitas UMKM*).
- **Mobile `< 1024px`**: Bottom sheet menempel di dasar layar (`items-end rounded-t-[24px] m3-sheet-shadow max-h-[90vh] overflow-y-auto`) dengan drag handle terpusat `32x4px` `#BDC1C6`.
- Mendukung penutupan via `Escape`, klik backdrop, fokus awal otomatis, dan penguncian scroll halaman saat terbuka.
- Pada **Tambah Entitas UMKM** (`create-entity-modal.tsx`): kolom `Nama Entitas` (`entity-name-input`), `Status Pajak` (`entity-tax-status-select`), `Wajib Pajak` (`entity-taxpayer-type-select`), `Bidang Usaha` (`entity-business-type-input`), info callout `#E8F0FE`, tombol `Batal`, dan tombol submit `Simpan Entitas` (`submit-create-entity`).

---

## 7. Standar Bahasa, Aksesibilitas & Responsivitas

### Bahasa & Anti-Slop Copywriting
- Gunakan Bahasa Indonesia sehari-hari yang sopan, tenang, dan mudah dipahami staf administrasi UMKM, dengan istilah baku dari `GLOSSARY.md` (selalu gunakan **Agen Pembukuan** secara konsisten, hindari istilah generik maupun nama agen lain).
- **Jangan gunakan** tanda pisah panjang (em dash) atau tanda hubung ganda pada teks antarmuka yang terlihat maupun contoh copywriting UI. Gunakan titik dua (`:`), koma (`,`), tanda kurung, atau titik pemisah (`•`).
- Jangan tampilkan emoji, statistik palsu, testimoni rekaan, avatar pengguna fiktif, atau tautan navigasi mati.

### Kondisi Data (Empty, Loading, Error)
- **Loading**: Tampilan placeholder ringan atau pesan singkat seperti `Memuat konteks Entitas...` di atas `#FFFFFF` / `#F8F9FA`.
- **Empty State**: Pesan ramah yang menyebutkan sebab dan langkah aksi nyata (misalnya di Gerbang Persetujuan: `Belum ada pengajuan yang menunggu. Unggah nota atau jalankan Agen Pembukuan untuk membuat draf.`).
- **Error State**: Banner `#FCE8E6` dengan teks `#B3261E`, penyebab singkat yang dapat dimengerti pengguna, dan tombol/petunjuk pemulihan.

### Aksesibilitas & Breakpoint (`1024px`)
- **Keyboard & Fokus**: Semua kontrol interaktif dapat diakses via `Tab` / `Enter` / `Space` / `Escape` (popover, overflow menu, dan `ResponsiveSheet`), dengan fokus ring `2px solid #0B57D0` dan `outline-offset: 2px`.
- **Ukuran Target Sentuh**: Minimum `48x48px` (`min-h-[48px]`) untuk seluruh aksi utama, tombol header/overflow, tab, switcher, dan navigasi mobile; minimal `40px`–`44px` pada kontrol desktop yang rapat.
- **Breakpoint Tunggal (`lg` / `1024px`)**:
  - **Desktop (`>= 1024px`, diuji pada `1440x900`)**: Rail kiri `264px` tetap terlihat, tabel Google Sheets tampil lapang, seluruh 4 bagian di `/laporan-pajak` tampil serentak, dan modal tampil terpusat.
  - **Mobile (`< 1024px`, diuji pada `390x844`)**: Header ringkas sticky + navigasi bawah 5-tab + bottom sheet + `PembukuanSwitcher` + **kartu bertumpuk (stacked cards)** untuk menggantikan tabel agar `document.documentElement.scrollWidth <= window.innerWidth` (nol scroll horizontal halaman di seluruh rute utama).

---

## 8. Kontrak Implementasi Teknis & Dekomposisi Modul

1. **Inventaris Lengkap `data-testid` (Disinkronkan dengan `SPEC.md` §4.3 dan Playwright E2E `tests/e2e/demo-smoke.spec.ts`)**:
   - **Shell, Navigasi & Modal Entitas** (`src/components/app-shell.tsx`, `mobile-entity-sheet.tsx`, `create-entity-modal.tsx`, `pembukuan-switcher.tsx`):
     `open-create-entity-button`, `entity-switcher`, `active-entity-tax-badge`, `approval-gate-badge`, `active-period-label`, `synthetic-data-banner`, `synthetic-data-popover`, `reset-demo-button`, `workspace-notice`, `sidebar-upload-cta`, `mobile-header`, `mobile-entity-switcher-trigger`, `mobile-entity-sheet`, `mobile-open-create-entity-button`, `mobile-demo-pill`, `mobile-overflow-button`, `mobile-overflow-menu`, `mobile-reset-demo-button`, `mobile-bottom-nav`, `mobile-nav-beranda`, `mobile-nav-dokumen`, `mobile-nav-persetujuan`, `mobile-nav-buku`, `mobile-nav-laporan`, `mobile-approval-gate-badge`, `mobile-pembukuan-switcher`, `entity-name-input`, `entity-tax-status-select`, `entity-taxpayer-type-select`, `entity-business-type-input`, `submit-create-entity`.
   - **Dashboard (`/`, `src/app/page.tsx`)**:
     `active-entity-heading`, `dashboard-cash-balance`, `dashboard-pending-approvals`, `dashboard-open-anomalies`, `dashboard-period-status`, `dashboard-account-count`, `dashboard-quick-actions`, `mobile-upload-fab`.
   - **Dokumen & Agen (`/dokumen-agen`, `src/app/dokumen-agen/page.tsx`, `src/components/agent-panel.tsx`)**:
     `document-dropzone`, `document-file-input`, `sample-kit-button`, `document-row`, `document-expand-toggle`, `mobile-doc-agent-tabs`, `mobile-tab-dokumen`, `mobile-tab-agen`, `agent-panel`, `run-agent-workflow-button`, `agent-command-input`, `agent-command-submit`, `agent-trace-panel`, `agent-run-status`, `agent-trace-step`, `agent-approval-pause`.
   - **Jurnal & Buku Besar (`/jurnal-buku-besar`, `src/app/jurnal-buku-besar/page.tsx`, `src/components/ledger/*`)**:
     `period-status-badge`, `new-draft-journal-button`, `mobile-new-draft-fab`, `request-close-period-button`, `close-period-form`, `draft-journal-form`, `save-draft-journal-button`, `correction-journal-form`, `ledger-search-input`, `posted-ledger-section`, `posted-journal-card`, `mobile-posted-journal-card`, `draft-journals-section`, `draft-journal-card`, `submit-draft-approval-button`, `coa-table`.
   - **Rekonsiliasi & Anomali (`/rekonsiliasi-anomali`, `src/app/rekonsiliasi-anomali/page.tsx`)**:
     `recon-matched-count`, `recon-mismatched-count`, `recon-unmatched-count`, `recon-anomaly-count`, `bank-import-input`, `bank-import-submit`, `run-reconciliation-button`, `detect-anomalies-button`, `bank-mutations-section`, `anomaly-card`, `propose-correction-button`.
   - **Gerbang Persetujuan (`/gerbang-persetujuan`, `src/app/gerbang-persetujuan/page.tsx`)**:
     `approval-tab-pending`, `approval-tab-history`, `approval-request-card`, `approve-button`, `edit-approve-button`, `reject-approval-button`, `confirm-reject-button`.
   - **Laporan & Pajak (`/laporan-pajak`, `src/app/laporan-pajak/page.tsx`, `src/components/reports/*`)**:
     `period-selector`, `export-pdf-financial`, `export-pdf-tax`, `export-csv-ledger`, `export-csv-income`, `export-csv-balance`, `export-csv-tax`, `mobile-export-sheet-trigger`, `mobile-export-sheet`, `mobile-export-pdf-financial`, `mobile-export-pdf-tax`, `mobile-export-csv-ledger`, `mobile-export-csv-income`, `mobile-export-csv-balance`, `mobile-export-csv-tax`, `income-statement-section`, `total-revenue-value`, `total-expenses-value`, `net-income-value`, `balance-sheet-section`, `neraca-balance-badge`, `total-assets-value`, `total-liabilities-value`, `total-equity-value`, `total-liabilities-equity-value`, `tax-summary-section`, `tax-summary-status`, `tax-regime-summary`, `request-finalize-tax-button`, `tax-net-payable-value`, `ppn-keluaran-value`, `ppn-masukan-value`, `tax-citation-link`, `regulation-search-section`, `regulation-search-input`, `regulation-category-chip`, `audit-log-section`, `audit-log-row`, `mobile-audit-log-row`.
2. **Aturan Keunikan `data-testid`**: Komponen responsif (dialog/sheet, `agent-panel`, `coa-table`, kartu `approval-request-card`) dirender sebagai satu instance DOM agar query strict-mode Playwright tidak bentrok; elemen berulang khusus desktop vs mobile memakai prefiks `mobile-*` pada versi mobile (`posted-journal-card` vs `mobile-posted-journal-card`, `audit-log-row` vs `mobile-audit-log-row`, `export-*` vs `mobile-export-*`).
3. **Jaga Aturan Domain & ADR-0001 / ADR-0003 / ADR-0004**: Posting tetap wajib melewati **Gerbang Persetujuan**, **Jurnal Terposting** tetap imutabel, isolasi `owner_scope` + lintas **Entitas** ketat (termasuk di **Sesi Sandbox** & akun produksi), dan seluruh animasi **Arva** / `MOTION 3` wajib menghormati `prefers-reduced-motion: reduce`.
4. **Dekomposisi Modul Terpadu (`< 800` baris per file sesuai `CODING_STANDARDS.md`)**:
   - Primitif & Shell: `src/components/ui/artha-sarva-logo.tsx`, `src/components/ui/responsive-sheet.tsx`, `src/components/ui/status-badge.tsx`, `src/components/app-shell.tsx`, `src/components/mobile-entity-sheet.tsx`, `src/components/pembukuan-switcher.tsx`, `src/components/create-entity-modal.tsx`.
   - Modul Jurnal & Buku Besar (`src/components/ledger/`): `posted-ledger-table.tsx`, `draft-journals-panel.tsx`, `chart-of-accounts-section.tsx`, `journal-modals.tsx`.
   - Modul Laporan & Pajak (`src/components/reports/`): `financial-statements-section.tsx`, `tax-summary-section.tsx`, `regulation-search-section.tsx`, `audit-log-section.tsx`, `export-sheet.tsx`.

---

## 9. Lampiran: Prompt Referensi Google Stitch (Tersinkronisasi)

Gunakan **Blok Design System** di bawah ini bila mereferensikan ulang atau memperluas layar di Google Stitch agar tetap konsisten dengan codebase final.

### Blok Design System Reusable

```text
Design System: Artha Sarva (Classic Google Workspace Material Design 3, Light Mode Only)
Audience: Everyday Indonesian small business (UMKM) owners and office admins who mostly use Microsoft Excel, Word, Google Sheets, Google Drive, and WhatsApp. Every screen must feel calm, humane, clean, trustworthy, and effortless to read on first glance.

Theme & Surface Hierarchy:
- Light Mode ONLY (no dark: utilities, no dark terminal blocks).
- App Canvas / Left Rail / Inset Strip Surface (--color-surface-canvas): #F8F9FA
- Primary Card, Sheet, Top Bar, Bottom Nav, Modal Surface (--color-surface): #FFFFFF
- Subtle Table Header / Toolbar / Neutral Chip Surface (--color-surface-hover): #F1F3F4
- Hairline Dividers & Card Borders (--color-outline): 1px solid #DADCE0
- Interactive Hover Border & Mobile Sheet Drag Handle (--color-outline-strong): #BDC1C6
- Input, Select & Outlined Button Borders (--color-outline-input): 1px solid #747775

Color Palette (Google Logo Colors with Strict Google Workspace Semantic Discipline):
- Primary Action (Google Blue filled buttons, --color-primary): #1A73E8 with #FFFFFF text (4.51:1 contrast)
- Primary Button Hover (--color-primary-hover): #1557B0 with #FFFFFF text (6.45:1 contrast)
- Primary Links, Active Underline Tabs & Focus Ring (--color-primary-ink): #0B57D0 (6.39:1 contrast on #FFFFFF)
- Active Navigation Pill & Segmented Control Fill (--color-primary-container): #D3E3FD with #041E49 text and icon (12.57:1 contrast)
- Soft Blue Info Tint (--color-info-container): #E8F0FE with #0B57D0 text (5.57:1 contrast)
- Primary Text (--color-on-surface): #1F1F1F | Secondary Body (--color-on-surface-variant): #444746 | Muted Captions/Table Headers (--color-on-surface-muted): #5F6368
- Google Green (Balanced, Posted, Approved, Matched, Open Period, High OCR Confidence): #E6F4EA fill with #137333 text (5.24:1), #34A853 decorative dot only
- Google Yellow/Amber (HITL Approval Gate, Pending Queue, Caution, Low OCR Confidence, Demo Notice): #FEF7E0 fill with #8A4F00 text (6.13:1), #F9AB00 or #FBBC05 decorative left border/dot only (never use bright yellow for text)
- Google Red (Errors, Rejected, Unbalanced, Mismatch, Critical Anomaly): #FCE8E6 fill with #B3261E text (5.55:1), #C5221F destructive button/text (5.80:1), #EA4335 decorative dot only
- Brand Mark Only: Geometric blue "A" ribbon SVG (ArthaSarvaLogo) with smooth rounded apex gradients (#1557B0, #1A73E8, #4285F4, #7BB3F7) beside clean "Artha Sarva" wordmark. Pair with code-built 2D dragon avatar Arva wearing headphones and a gold "$" medallion. Never use #4285F4 for text or button fills.

Typography & Icons (100% Self-Hosted, Zero External CDN Links):
- Headings, Navigation, Buttons & Labels: next/font/google Plus Jakarta Sans (weights 400-700)
- Tables, Dates, Account Codes & Indonesian Rupiah Currency (e.g., Rp 18.450.000): next/font/google Roboto (weights 400-600) with tabular-nums, always right-aligned in numeric columns
- Icons: Self-hosted lucide-react outline icons (FileText, BookOpen, ShieldCheck, FileCheck2, MessageSquare, Plus, Play, Upload), always paired with Bahasa Indonesia labels. No emojis, no cartoon robots, no glowing gradients, no sparkles, no lightning icons.

Layout & Responsive Breakpoint (lg / 1024px):
- Desktop (>= 1024px, 1440px viewport):
  - Top Bar (64px, #FFFFFF, 1px bottom border #DADCE0): Left has ArthaSarvaLogo. Center has live Entitas Aktif dropdown, tax/taxpayer chips, and "+ Entitas Baru" button. Right has active Periode Akuntansi pill, compact amber "Data Demo Sintetis" indicator (opening an accessible "Mode Demo Instan" disclaimer popover), and outlined "Reset Data Demo" button.
  - Left Rail (264px, #F8F9FA, Google Drive/Gmail style): Elevated white pill button "+ Unggah Dokumen" at the top (drive-pill-shadow, Google Blue plus icon), followed by 6 routes grouped into HARIAN (Dashboard, Dokumen & Agen, Gerbang Persetujuan with amber badge), PEMBUKUAN (Jurnal & Buku Besar, Rekonsiliasi & Anomali), and LAPORAN (Laporan & Pajak with "+ Jejak Audit").
- Mobile (< 1024px, 390px viewport):
  - Sticky Compact Header: Compact ArthaSarvaLogo icon, truncated Entitas pill opening the Entity Switcher Bottom Sheet (with "+ Entitas Baru" closing the switcher first), compact "Demo" pill, 48x48px more_vert overflow menu ("Reset Data Demo" + full synthetic-data disclaimer), and a #F8F9FA status sub-strip.
  - Fixed 5-Tab M3 Bottom Navigation Bar (80px height, #FFFFFF, 1px top border #DADCE0): Beranda, Dokumen, Persetujuan (with badge), Buku (active for both Jurnal & Rekonsiliasi), Laporan.
  - Primary Views: Stacked cards on mobile (zero horizontal table scrolling on primary mobile views), 48dp touch targets, and ResponsiveSheet bottom sheets (rounded-t-[24px] with 32x4px #BDC1C6 drag handle) instead of desktop centered dialogs (24px radius).
- Copywriting Rule: All visible UI copy is in clear Bahasa Indonesia using canonical GLOSSARY.md terms (always "Agen Pembukuan", never generic or alternative agent labels). Never use em dashes or double hyphens in visible UI copy.
```

### Prompt 1: App Shell & Dashboard (`/dashboard`)

```text
Apply the Artha Sarva Design System (Classic Google Workspace M3, Light Mode only, Google Blue #1A73E8 primary, #1557B0 hover, #1F1F1F on-surface, self-hosted Plus Jakarta Sans + Roboto tabular-nums, lucide-react outline icons).

Design the main App Shell and Dashboard screen ("Dashboard") for Artha Sarva, an Indonesian UMKM bookkeeping web app.

Desktop App Shell (>= 1024px):
- Top bar (64px, #FFFFFF, 1px solid #DADCE0 bottom border):
  - Left: ArthaSarvaLogo (geometric blue "A" ribbon SVG) + wordmark "Artha Sarva".
  - Center: Live Entitas Aktif select dropdown, tax status chip ("Non-PKP" or "PKP"), taxpayer chip ("Orang Pribadi" or "Badan"), and "+ Entitas Baru" button.
  - Right: Active Periode Akuntansi pill, compact amber "Data Demo Sintetis" indicator button (#FEF7E0 fill, #8A4F00 text) toggling a "Mode Demo Instan" disclaimer popover, and outlined button "Reset Data Demo".
- Left rail (264px, #F8F9FA):
  - Elevated white pill button at top: "+ Unggah Dokumen" (min-h 48px, Google Blue plus icon, drive-pill-shadow).
  - Group "HARIAN": "Dashboard" (active pill #D3E3FD, #041E49 text), "Dokumen & Agen", "Gerbang Persetujuan" with amber count badge.
  - Group "PEMBUKUAN": "Jurnal & Buku Besar", "Rekonsiliasi & Anomali".
  - Group "LAPORAN": "Laporan & Pajak" with small subtitle "+ Jejak Audit".

Mobile App Shell (< 1024px):
- Sticky compact header: Compact ArthaSarvaLogo mark, truncated Entitas pill opening an Entity Switcher Bottom Sheet, compact amber "Demo" pill, 48x48px more_vert overflow button (menu with "Reset Data Demo" and synthetic-data disclaimer), and a #F8F9FA status sub-strip ("Non-PKP • Desember 2026 • Terbuka").
- Fixed 5-tab M3 bottom navigation bar (80px height): "Beranda", "Dokumen", "Persetujuan" (with badge), "Buku", "Laporan".

Main Content ("Dashboard", action-first calm home on #F8F9FA canvas):
1. Entity Header: Eyebrow "Dashboard Entitas" (#0B57D0), live entity heading (#1F1F1F), 1-line helper with business type, tax regime, and synthetic NPWP.
2. Top 4 Summary KPI Cards (4 columns desktop, 2x2 compact grid mobile, #FFFFFF, 1px solid #DADCE0, 12px radius):
   - "Akun Kas & Bank" | Wallet icon (#1A73E8) | live balance (tabular-nums) | active cash/bank account codes
   - "Gerbang Persetujuan" | ShieldCheck icon (#8A4F00) | live pending count | amber indicator "Menunggu persetujuan Anda"
   - "Anomali Terbuka" | AlertTriangle icon | live open count | status helper
   - "Periode Akuntansi" | Calendar icon (#137333) | active period label | status badge
3. "Langkah Cepat" Section (3 equal cards on desktop, clean stacked action list on mobile):
   - "Unggah Nota" -> /dokumen-agen
   - "Cek Persetujuan" (with live queue count) -> /gerbang-persetujuan
   - "Lihat Laporan" -> /laporan-pajak
4. "Ringkasan Daftar Akun SAK EMKM" Card: Live total active account count, link to /jurnal-buku-besar, and 5 category counters ("Aset", "Liabilitas", "Ekuitas", "Pendapatan", "Beban") as 5 tiles on desktop and scrollable chips on mobile.
5. Mobile Extended FAB (bottom-24 right-4, rounded-2xl, 56px height): "+ Unggah Nota" (with pb-36 bottom clearance on <main> content).
```

### Prompt 2: Dokumen & Agen (`/dokumen-agen`)

```text
Apply the Artha Sarva Design System (Classic Google Workspace M3, Light Mode only, #1A73E8 primary, #1557B0 hover, #1F1F1F on-surface, self-hosted Plus Jakarta Sans + Roboto tabular-nums, lucide-react outline icons). Reuse the Desktop Top Bar + Left Rail and Mobile Compact Header + 5-Tab Bottom Nav.

Design the "Dokumen & Agen" screen as a calm 2-column Google Workspace layout (55% left / 45% right on desktop >= 1024px) and a 2-option mobile segmented switcher ("Dokumen Sumber (N)" | "Agen Pembukuan") that keeps the Agen Pembukuan panel mounted in the DOM so active NDJSON streams continue uninterrupted when switching tabs.

Left Column: Dokumen Sumber (Google Drive style):
1. Upload Card (#FFFFFF, 1px solid #DADCE0, 16px radius):
   - Dashed dropzone (#F8F9FA fill, #747775 dashed border, focus ring #0B57D0) supporting drag-and-drop and file selection with selected file preview.
   - Document type selector ("Nota Belanja", "Faktur Pemasok", "Bukti Transfer WA", "Mutasi Bank", "Dokumen Lain"), primary Google Blue pill "Unggah Dokumen", and outlined pill "Muat Sampel Nota & Mutasi BCA".
2. Uploaded Document List Card (#FFFFFF, 1px solid #DADCE0, 16px radius):
   - Scannable rows showing filename, document type chip, overall accuracy badge (green >= 75%, amber < 75%), vendor, date, and tabular-nums total.
   - Clicking a row expands full OCR extracted fields, line items, per-field confidence badges, tax hints, and "Buat Draf Jurnal" / "Ajukan ke Gerbang Persetujuan" actions.

Right Column: Agen Pembukuan (calm Google Workspace assistant card):
- White card (#FFFFFF, 1px solid #DADCE0, 16px radius) with a 4px Google Blue (#1A73E8) top accent bar.
- Header: Calm FileText icon, title "Agen Pembukuan" (canonical GLOSSARY.md naming only), badge "13 Tool Otonom • 4 Gerbang HITL", and 1-line helper.
- Prominent primary filled Google Blue pill button: "Jalankan Alur Agen".
- Plain-Indonesian Command Bar (Enter-to-submit textarea + 48dp/40dp send button) and 3 clickable quick-prompt chips.
- Calm Light-Mode Checklist Progress Panel (#F8F9FA inset, zero dark terminal styling): pairs plain-Indonesian step explanations with subtle tool name chips (e.g., create_draft_journal, request_post_journals), "OTONOM" / "GERBANG HITL" verification chips, and execution latency.
- Prominent Amber Pause Card (#FEF7E0 fill, 4px left border #F9AB00, #8A4F00 text) with direct button linking to /gerbang-persetujuan, plus selectable run history.
```

### Prompt 3: Jurnal & Buku Besar (`/jurnal-buku-besar`)

```text
Apply the Artha Sarva Design System (Classic Google Workspace M3, Light Mode only, #1A73E8 primary, #1557B0 hover, #1F1F1F on-surface, self-hosted Plus Jakarta Sans + Roboto tabular-nums, lucide-react outline icons).

Design the "Jurnal & Buku Besar" screen with an airy Google Sheets aesthetic on desktop (>= 1024px) and stacked mobile cards (< 1024px).

Mobile Navigation (< 1024px):
- Top of page: Mobile "Pembukuan" segmented switcher ("Jurnal & Akun" active | "Rekonsiliasi (N)").
- 3 scrollable sub-tabs: "Jurnal Terposting", "Draf Jurnal (N)", "Daftar Akun (N)".
- Floating extended FAB "+ Buat Draf" (bottom-24 right-4, hidden when period is closed) with pb-36 bottom clearance.

Desktop Header & Tabs (>= 1024px):
- Header: Title "Jurnal & Buku Besar", period status pill ("Terbuka" / "Tutup Buku"), outlined pill "Ajukan Tutup Buku", and filled Google Blue pill "+ Buat Draf Jurnal".
- Material 3 underline tabs: "Buku Besar & Daftar Akun" | "Draf Jurnal (N)".

Sections:
1. "Jurnal Terposting": Searchable unified Google Sheets table on desktop (grouped 2+ Debit/Kredit lines per entry including PKP PPN lines, green "Terposting" lock badge, and per-row "Jurnal Koreksi" button) and stacked cards on mobile (zero horizontal table scrolling).
2. "Draf Jurnal": Responsive draft journal cards with "Ubah", "Hapus", and "Ajukan ke Gerbang Persetujuan".
3. "Daftar Akun SAK EMKM": Category filter pills ("Semua", "Aset", "Liabilitas", "Ekuitas", "Pendapatan", "Beban") above the Google Sheets table on desktop and stacked cards on mobile.
4. "Buat / Ubah Draf Jurnal", "Ajukan Jurnal Koreksi", and "Ajukan Tutup Buku" presented via ResponsiveSheet (centered 24px dialog on desktop, rounded-t-[24px] bottom sheet with #BDC1C6 drag handle on mobile) with live green "Seimbang" (Debit = Kredit) validation.
```

### Prompt 4: Rekonsiliasi & Anomali (`/rekonsiliasi-anomali`)

```text
Apply the Artha Sarva Design System (Classic Google Workspace M3, Light Mode only, #1A73E8 primary, #1557B0 hover, #1F1F1F on-surface, self-hosted Plus Jakarta Sans + Roboto tabular-nums, lucide-react outline icons).

Design the "Rekonsiliasi & Anomali" screen using crisp Google Sheets tables on desktop and stacked mobile cards on < 1024px.

Mobile Navigation (< 1024px):
- Top of page: Mobile "Pembukuan" segmented switcher ("Jurnal & Akun" | "Rekonsiliasi (N)" active with #D3E3FD fill and #041E49 text).

Summary Strip (4 columns desktop, 2x2 grid mobile, #FFFFFF, 1px solid #DADCE0, 12px radius):
- "Cocok" (green #137333), "Selisih" (red #B3261E), "Belum Tercatat" (amber #8A4F00), "Anomali Terbuka" (amber/red).

Single Responsive Import & Action Toolbar:
- CSV/XLSX bank statement picker ("Impor Mutasi Bank (CSV/XLSX)") + "Impor File", "Deteksi Anomali", and filled Google Blue "Jalankan Rekonsiliasi".

Section 1: "Mutasi Bank":
- Desktop (>= 1024px): Airy Google Sheets table with right-aligned tabular-nums +/- Rupiah amounts, semantic status pills, and matching notes.
- Mobile (< 1024px): Clean stacked mutation cards (zero horizontal table scroll).

Section 2: "Daftar Anomali":
- Severity-coded cards (4px #EA4335 left border for Kritis, 4px #F9AB00 for Peringatan, blue for Info) with anomaly class chip, plain-Indonesian explanation, and "Ajukan Koreksi ke Gerbang Persetujuan" button (full-width 48dp target on mobile).
```

### Prompt 5: Gerbang Persetujuan (`/gerbang-persetujuan`)

```text
Apply the Artha Sarva Design System (Classic Google Workspace M3, Light Mode only, #1A73E8 primary, #1557B0 hover, #1F1F1F on-surface, self-hosted Plus Jakarta Sans + Roboto tabular-nums, lucide-react outline icons).

Design the "Gerbang Persetujuan" screen (Human-in-the-Loop safety gate) so UMKM owners feel confident and in control before approving proposals from Agen Pembukuan or team members.

Tabs (Material 3 underline tabs):
- "Menunggu Persetujuan (N)" (active, #0B57D0 text and 3px bottom bar)
- "Riwayat Keputusan (N)"

Stacked Step-by-Step Approval Cards:
- White card (#FFFFFF, 1px solid #DADCE0, 16px radius) with 4px solid Google Amber (#F9AB00) left accent border and soft amber top strip (#FEF7E0).
- Shows request type pill, requester ("Agen Pembukuan" or user), timestamp, plain-Indonesian rationale, and evidence summary.
- Balanced Debit/Kredit preview: airy Google Sheets mini-table with "Seimbang" footer on desktop, clean stacked Debit/Kredit rows on mobile (plus period-close lock callout for CLOSE_PERIOD and tax-finalization impact callout for FINALIZE_TAX_SUMMARY).
- Decision Action Bar (48dp touch targets on mobile, no FAB overlap):
  - "Tolak" (#C5221F, opens mandatory rejection reason panel recorded to Jejak Audit)
  - "Ubah & Setujui" (shown ONLY for journal requests, opens responsive inline Debit/Kredit editor with live balance validation)
  - "Setujui & Posting" (filled Google Blue #1A73E8 primary CTA)
```

### Prompt 6: Laporan & Pajak + Jejak Audit (`/laporan-pajak`)

```text
Apply the Artha Sarva Design System (Classic Google Workspace M3, Light Mode only, #1A73E8 primary, #1557B0 hover, #1F1F1F on-surface, self-hosted Plus Jakarta Sans + Roboto tabular-nums, lucide-react outline icons).

Design the "Laporan & Pajak" screen (+ Jejak Audit) using printable-looking Google Sheets white cards on desktop and 4 focused section tabs + an Export Bottom Sheet on mobile (< 1024px).

Page Header & Export Controls:
- Single responsive Periode Akuntansi selector.
- Desktop (>= 1024px): Full export toolbar ("Unduh PDF Laporan", "Unduh PDF Pajak", plus CSV pills "CSV Buku Besar", "CSV Laba Rugi", "CSV Neraca", "CSV Pajak").
- Mobile (< 1024px): "Unduh PDF / CSV" button opening an Export Bottom Sheet (ResponsiveSheet, rounded-t-[24px], #BDC1C6 drag handle) with all 2 PDF and 4 CSV 48dp download actions.

Mobile 4 Scrollable M3 Section Tabs (< 1024px):
- "Keuangan" | "Pajak" | "Regulasi" | "Jejak Audit" (toggled via CSS visibility so all 4 sections render simultaneously as single DOM instances on desktop >= 1024px).

Sections:
1. "Laporan Keuangan SAK EMKM": Itemized Laporan Laba Rugi + balanced Laporan Posisi Keuangan (Neraca) with live "Neraca Seimbang" badge.
2. "Ringkasan Pajak": Dual Non-PKP (PPh Final 0,5% PP 55/2022 + Rp 500jt exemption tracker) and PKP (PPN Keluaran vs PPN Masukan 11%) summary with clickable citations and "Ajukan Finalisasi Pajak".
3. "Referensi Regulasi Pajak": Keyword search input and 4 toggleable category filter chips ("PP 55/2022", "UU HPP", "PMK PPN", "SAK EMKM").
4. "Jejak Audit": Immutable read-only log ("Terkunci Permanen") as an airy Google Sheets table on desktop and stacked cards on mobile, with light-mode (#F8F9FA) collapsible "Lihat State" BEFORE/AFTER diffs (zero dark terminal styling).
```

### Prompt 7: Modal & Bottom Sheet `Tambah Entitas UMKM`

```text
Apply the Artha Sarva Design System (Classic Google Workspace M3, Light Mode only, #1A73E8 primary, #1557B0 hover, #1F1F1F on-surface, self-hosted Plus Jakarta Sans).

Design the "Tambah Entitas UMKM" ResponsiveSheet component over a softly dimmed backdrop (bg-[#1F1F1F]/45):
- Desktop (>= 1024px): Centered white #FFFFFF dialog, max-width 460px, 24px border radius, m3-dialog-shadow.
- Mobile (< 1024px): Anchored bottom sheet, rounded-t-[24px], centered 32x4px #BDC1C6 drag handle, m3-sheet-shadow, max-h-[90vh] overflow-y-auto.
- Header: Title "Tambah Entitas UMKM", 1-line helper "Daftar Akun standar SAK EMKM dan Periode Akuntansi terbuka akan dibuat otomatis.", circular close button.
- Form Fields (8px radius, 1px solid #747775 border, #0B57D0 focus ring, 48px mobile / 42px desktop height):
  1. "Nama Entitas" (placeholder "Contoh: Toko Kue Harapan (Demo)")
  2. 2-column row on desktop (stacked on mobile): "Status Pajak" ("Non-PKP (PPh Final 0,5%)" / "PKP (PPN Masukan/Keluaran)") & "Wajib Pajak" ("Orang Pribadi" / "Badan (CV / PT)")
  3. "Bidang Usaha" (placeholder "Contoh: Kuliner / F&B, Perdagangan, Jasa")
- Info Callout (#E8F0FE fill, #0B57D0 icon and text, 12px radius).
- Footer: "Batal" (outlined #747775) and primary filled Google Blue pill "Simpan Entitas" (#1A73E8 fill, #1557B0 hover, #FFFFFF text).
```
