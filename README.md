# Artha Sarva

> **Ruang Kerja Akuntansi Agentic Human-in-the-Loop (HITL) untuk UMKM & KJA Indonesia berbasis SAK EMKM**

![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Vercel AI SDK](https://img.shields.io/badge/Vercel_AI_SDK-4.3-000000?logo=vercel)
![Gemini 2.5 Flash](https://img.shields.io/badge/Gemini-2.5_Flash-4285F4?logo=google&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-emerald)

Artha Sarva adalah aplikasi web pembukuan modern yang membantu staf akuntansi UMKM dan Kantor Jasa Akuntansi (KJA) mengolah **Dokumen Sumber** (nota belanja, faktur pemasok, bukti transfer WhatsApp, dan file **Mutasi Bank** CSV/XLSX) menjadi **Draf Jurnal** double-entry, **Rekonsiliasi Bank**, deteksi 5 kelas **Anomali**, **Laporan Keuangan** SAK EMKM, serta **Ringkasan Pajak** dengan sitasi regulasi Indonesia — sambil menjaga integritas **Buku Besar** melalui **Gerbang Persetujuan** yang dipaksakan di level kode (*code-enforced HITL*) dan **Jejak Audit** permanen.

- **Kompetisi:** Tech League 2026 — Preliminary MVP
- **Arsitektur & Keputusan Desain:** [ADR-0001 Immutable Ledger & HITL](docs/adr/0001-immutable-ledger-with-code-enforced-hitl.md) • [ADR-0002 Instant Demo Mode](docs/adr/0002-supabase-with-frictionless-demo-mode.md) • [Glosarium Domain](GLOSSARY.md)

---

## Key Features

- **Mode Demo Instan (Zero Login Wall):** Langsung masuk ke 2 **Entitas** demo sintetis yang sudah memiliki **Daftar Akun** SAK EMKM, **Periode Akuntansi**, dan saldo awal **Buku Besar** seimbang (`Warung Kopi Nusantara` — Non-PKP Orang Pribadi; `CV Dagang Sejahtera Mandiri` — PKP Badan dengan `PPN Masukan` & `PPN Keluaran`). Dilengkapi tombol **Reset Data Demo** sekali klik.
- **Agen Pembukuan Multi-Step (Vercel AI SDK + Gemini 2.5 Flash):** Satu orkestrator terpadu yang dapat dijalankan lewat tombol langsung (*Jalankan Agen Pembukuan*) maupun **Command Bar Agen (Bahasa Indonesia)**, lengkap dengan streaming jejak eksekusi langkah-demi-langkah (`agent_runs`, `agent_tool_calls`, dan `audit_logs`).
  - **10 Tool Otonom:** `extract_source_document`, `list_chart_of_accounts`, `check_duplicate_documents`, `create_draft_journal`, `parse_bank_statement`, `reconcile_bank_mutations`, `detect_ledger_anomalies`, `generate_financial_statements`, `calculate_preliminary_tax`, `search_tax_regulation`.
  - **4 Tool Terkunci Gerbang HITL:** `request_post_journals`, `request_correction_journal`, `request_close_period`, `request_finalize_tax_summary` — secara kode hanya dapat membuat item `PENDING` di **Gerbang Persetujuan** dan tidak pernah langsung memodifikasi **Buku Besar**, **Periode Akuntansi**, atau status final **Ringkasan Pajak**.
- **Ekstraksi Dokumen Sumber & Synthetic Sample Kit:** Unggah foto nota, PDF faktur, bukti transfer WA, atau CSV/XLSX bank dengan penanda bidang keyakinan rendah (`< 75%`). Tersedia tombol **Muat Sampel Nota & Mutasi BCA** untuk uji coba cepat termasuk nota duplikat dan selisih mutasi.
- **Rekonsiliasi Bank & 5 Kelas Anomali:** Pencocokan otomatis **Mutasi Bank** terhadap jurnal Kas/Bank serta deteksi duplikat dokumen/transaksi, selisih mutasi bank, ketidakseimbangan jurnal, transaksi tak wajar, dan risiko salah klasifikasi/pajak.
- **Buku Besar Permanen & Gerbang Persetujuan:** Trigger PostgreSQL menjamin `Debit = Kredit` dan mencegah edit/hapus pada **Jurnal Terposting**; perbaikan wajib melalui **Jurnal Koreksi** yang disetujui manusia.
- **Laporan Keuangan SAK EMKM, Ringkasan Pajak & Ekspor:** Perhitungan deterministik *Laporan Laba Rugi* dan *Neraca* (`Aset = Liabilitas + Ekuitas`), kalkulasi **PPh Final UMKM 0,5%** (batas Rp500 juta WP Orang Pribadi sesuai PP 55/2022) & **PPN PKP 11%** lengkap dengan tautan sitasi regulasi (PP 55/2022, UU HPP, PMK 18/2021, SAK EMKM), serta ekspor server-side **PDF** (`pdf-lib`) & **CSV**.
- **Dashboard KPI Real-Time:** Memantau saldo Kas/Bank dari **Buku Besar**, jumlah pengajuan tertunda di **Gerbang Persetujuan**, jumlah **Anomali** terbuka, dan status **Periode Akuntansi** (*Terbuka* / *Tutup Buku*).

---

## Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| Frontend & Fullstack Framework | Next.js 15 (App Router), React 19, TypeScript 5 |
| Styling & Ikon | Tailwind CSS v4, Lucide React |
| Agentic AI & Orkestrasi | Vercel AI SDK (`ai` v4.3), `@ai-sdk/google` (`gemini-2.5-flash`), swappable `GeminiAdapter` dengan fallback stub deterministik |
| Database | PostgreSQL 16 (`pg`), migrasi SQL idempoten dengan trigger immutability & balance |
| Penyimpanan Dokumen | Supabase Storage (opsional) dengan fallback filesystem lokal (`.local-storage/`) |
| Validasi & Ekspor | Zod, `pdf-lib` (PDF server-side), generator CSV deterministik |
| Pengujian | Vitest (integration tests terhadap PostgreSQL riil), Playwright (E2E browser tests) |

---

## System Prerequisites

- **Node.js** `>= 20` (pengembangan diuji pada `v26.15.0`)
- **pnpm** `>= 9` (disarankan; atau `npm`)
- **PostgreSQL 16** (lokal, Docker, atau Supabase Postgres)
- *(Opsional)* **Google Generative AI API Key** untuk mode live `gemini-2.5-flash` (tanpa API key, mode stub deterministik otomatis aktif agar demo tetap berjalan lancar)
- *(Opsional)* Kredensial **Supabase Storage** untuk penyimpanan file cloud (tanpa kredensial, otomatis memakai folder lokal `.local-storage/`)

---

## Environment Variables

Salin `.env.example` menjadi `.env.local` dan sesuaikan nilainya:

| Variabel | Wajib | Default / Contoh | Keterangan |
| --- | --- | --- | --- |
| `DATABASE_URL` | Ya | `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva` | String koneksi PostgreSQL utama |
| `TEST_DATABASE_URL` | Untuk tes | `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_test` | Database terisolasi untuk Vitest integration test |
| `E2E_DATABASE_URL` | Opsional | `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_e2e` | Database terisolasi untuk Playwright E2E |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Opsional | *(kosong)* | API key Gemini 2.5 Flash via `@ai-sdk/google` |
| `USE_STUB_GEMINI` | Opsional | `true` | Jika `true` (atau API key kosong), memakai stub deterministik |
| `NEXT_PUBLIC_SUPABASE_URL` | Opsional | *(kosong)* | URL project Supabase (untuk Supabase Storage) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Opsional | *(kosong)* | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Opsional | *(kosong)* | Service role key untuk upload dokumen ke Supabase Storage |

---

## Getting Started

1. **Clone repositori dan pasang dependensi:**

   ```bash
   git clone https://github.com/Rasshqa/Artha-Sarva.git
   cd Artha-Sarva
   pnpm install --frozen-lockfile
   ```

2. **Siapkan environment variable:**

   ```bash
   cp .env.example .env.local
   ```

3. **Jalankan PostgreSQL 16 (contoh via Docker):**

   ```bash
   docker run -d --name arthasarva-pg-dev \
     -e POSTGRES_USER=arthasarva \
     -e POSTGRES_PASSWORD=arthasarva \
     -e POSTGRES_DB=arthasarva \
     -p 55432:5432 postgres:16-alpine
   ```

4. **Jalankan migrasi database:**

   ```bash
   pnpm db:migrate
   ```

   `pnpm db:migrate` hanya menjalankan migrasi skema SQL. Data demo sintetis di-seed otomatis melalui `ensureDemoSeeded()` saat akses aplikasi/API pertama kali (atau dapat direset kapan saja dengan `pnpm db:reset-demo`).

5. **Jalankan server pengembangan:**

   ```bash
   pnpm dev
   ```

   Buka [http://localhost:3000](http://localhost:3000) di browser.

6. **Perintah verifikasi kualitas:**

   ```bash
   pnpm typecheck          # Pemeriksaan tipe TypeScript
   pnpm test:integration   # Vitest integration tests (Postgres riil)
   pnpm test:e2e           # Playwright E2E demo smoke test (desktop & mobile)
   pnpm build              # Build produksi Next.js
   ```

---

## Usage Example

Alur demo *1-take* (< 3 menit) di Artha Sarva:

1. **Masuk langsung (tanpa login):** Dashboard menampilkan `Warung Kopi Nusantara (Demo)` (Non-PKP) dengan saldo Kas/Bank awal, **Anomali** terbuka (`0`), **Gerbang Persetujuan** tertunda (`0`), dan **Periode Akuntansi** `Desember 2026` (*Terbuka*).
2. **Muat data sampel:** Buka menu **Dokumen & Agen**, lalu klik **Muat Sampel Nota & Mutasi BCA** untuk mengunggah nota sintetis (termasuk duplikat & bukti transfer WA) dan file mutasi BCA.
3. **Jalankan Agen Pembukuan:**
   - Klik **Jalankan Agen Pembukuan**, **atau**
   - Ketik instruksi di **Command Bar Agen (Bahasa Indonesia)**, misalnya:
     *"Proses semua nota, rekonsiliasi BCA, deteksi Anomali, buat Draf Jurnal & ajukan ke Gerbang Persetujuan."*
   - Amati panel **Jejak Eksekusi Agen Pembukuan** yang melakukan streaming setiap pemanggilan tool (`OTONOM` vs `GERBANG HITL`), hasil database, lalu berhenti sementara di **Gerbang Persetujuan**.
4. **Tinjau di Gerbang Persetujuan:** Buka `/gerbang-persetujuan`, periksa bukti dan selisih Debit/Kredit, lalu **Setujui** (atau **Ubah & Setujui** / **Tolak** dengan alasan wajib).
5. **Verifikasi Laporan, Pajak & Jejak Audit:** Buka `/laporan-pajak` untuk melihat **Neraca** yang seimbang (`Aset = Liabilitas + Ekuitas`), **Laba Rugi**, **Ringkasan Pajak** lengkap dengan tautan regulasi (PP 55/2022 / UU HPP), unduh PDF/CSV, dan periksa seluruh entri **Jejak Audit**.
6. **Coba Entitas PKP & Reset:** Ganti Entitas di sidebar ke `CV Dagang Sejahtera Mandiri (Demo)` untuk melihat perhitungan PPN Masukan/Keluaran, lalu klik **Reset Data Demo** kapan saja untuk mengembalikan kondisi awal.

Contoh pemanggilan API orkestrator secara langsung:

```bash
curl -N -X POST http://localhost:3000/api/entities/11111111-1111-4111-8111-111111111111/agent/run \
  -H "Content-Type: application/json" \
  -d '{
    "triggerMode": "COMMAND_BAR",
    "instruction": "Hitung Ringkasan Pajak awal dan cari sitasi regulasi PP 55/2022.",
    "stream": true
  }'
```

---

## Demo Credentials

Artha Sarva menggunakan **Mode Demo Instan tanpa dinding login** (*zero login wall*) agar juri dan pengguna dapat langsung menguji seluruh alur kerja dalam sekali klik:

- **Login / Password:** Tidak diperlukan.
- **Entitas Demo Sintetis (di-seed otomatis):**
  1. `Warung Kopi Nusantara (Demo)` — ID `11111111-1111-4111-8111-111111111111` (Non-PKP, WP Orang Pribadi, PPh Final UMKM 0,5%)
  2. `CV Dagang Sejahtera Mandiri (Demo)` — ID `22222222-2222-4222-8222-222222222222` (PKP, WP Badan, PPN Masukan/Keluaran 11%)
- **Disclaimer Data Sintetis:** Seluruh nama usaha, NPWP, nota belanja, bukti transfer WhatsApp, mutasi rekening bank BCA, dan angka laporan di dalam aplikasi maupun *Sample Kit* adalah **100% data sintetis/fiktif** untuk keperluan demonstrasi dan pengujian. Aplikasi ini tidak terhubung ke rekening bank asli maupun sistem pelaporan DJP/e-Faktur.

---

## License & Acknowledgments

- **Lisensi:** MIT License (hak cipta © 2026 Tim Artha Sarva).
- **Standar & Rujukan Publik:**
  - Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah (**SAK EMKM**) — Ikatan Akuntan Indonesia (IAI).
  - Peraturan Pemerintah No. 55 Tahun 2022 (**PP 55/2022**), Undang-Undang No. 7 Tahun 2021 (**UU HPP**), dan **PMK No. 18/PMK.03/2021**.
- **Ucapan Terima Kasih:** Disusun untuk **Tech League 2026** menggunakan ekosistem open-source Next.js, React, PostgreSQL, Tailwind CSS, Vercel AI SDK, Google Gemini, `pdf-lib`, Vitest, dan Playwright.
