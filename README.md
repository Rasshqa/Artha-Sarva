# Artha Sarva

> **Ruang Kerja Akuntansi Agentic Human-in-the-Loop (HITL) untuk UMKM & KJA Indonesia berbasis SAK EMKM**

![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Vercel AI SDK](https://img.shields.io/badge/Vercel_AI_SDK-4.3-000000?logo=vercel)
![Gemini 2.5 Flash](https://img.shields.io/badge/Gemini-2.5_Flash-4285F4?logo=google&logoColor=white)
![Motion](https://img.shields.io/badge/Motion-15-0055FF)
![License: MIT](https://img.shields.io/badge/License-MIT-emerald)

Artha Sarva adalah aplikasi web pembukuan modern yang membantu pemilik UMKM dan Kantor Jasa Akuntansi (KJA) mengolah **Dokumen Sumber** (nota belanja, faktur pemasok, bukti transfer WhatsApp, dan file **Mutasi Bank** CSV/XLSX) menjadi **Draf Jurnal** double-entry, **Rekonsiliasi Bank**, deteksi 5 kelas **Anomali**, **Laporan Keuangan** SAK EMKM, serta **Ringkasan Pajak** dengan sitasi regulasi Indonesia — sambil menjaga integritas **Buku Besar** melalui **Gerbang Persetujuan** yang dipaksakan di level kode (*code-enforced HITL*) dan **Jejak Audit** permanen.

- **Kompetisi:** Tech League 2026 (Code Freeze: 6 Januari 2027, 23:59 WIB)
- **Arsitektur & Keputusan Desain:** [ADR-0001 Immutable Ledger & HITL](docs/adr/0001-immutable-ledger-with-code-enforced-hitl.md) • [ADR-0003 Dual-Mode Auth & Sesi Sandbox](docs/adr/0003-dual-mode-auth-and-isolated-demo-sandbox.md) • [ADR-0004 Arva 2D Avatar & Expressive Motion](docs/adr/0004-code-built-2d-avatar-and-expressive-motion.md) • [Glosarium Domain](GLOSSARY.md) • [Spesifikasi Desain](DESIGN.md)

---

## 1. Key Features

- **Dual-Mode Auth & Sesi Sandbox Terisolasi (ADR-0003):**
  - **Sesi Sandbox Instan (Zero Login Wall):** Setiap pengunjung yang menekan **Coba Sesi Sandbox** di `/` (atau membuka `/dashboard` langsung dari QR code poster) otomatis mendapat ruang kerja terisolasi (`owner_scope = demo:<session_id>`, masa berlaku 24 jam) berisi 2 **Entitas** sintetis seimbang tanpa mengganggu pengunjung lain. Dilengkapi tombol **Reset Data Demo** per sesi.
  - **Akun Produksi (`/daftar` & `/masuk`):** Pemilik UMKM dan akuntan KJA dapat mendaftar dan masuk melalui `AuthAdapter` (Supabase Auth di produksi, fallback PostgreSQL lokal untuk dev/CI). Setiap keputusan di **Gerbang Persetujuan** dan entri **Jejak Audit** merekam nama dan peran aktor asli (`Pemilik UMKM` / `Akuntan KJA`).
- **Landing Page Interaktif (`/`) & Expressive Purposeful Motion (`MOTION 3`):** Showcase produk interaktif dengan hero **Arva**, simulasi 4 tahap pipeline (**Dokumen Sumber** → **Agen Pembukuan** → **Gerbang Persetujuan** → **Laporan & Pajak**), animasi spring `motion` yang menghormati `prefers-reduced-motion`, dan stempel `TERPOSTING` saat jurnal disetujui.
- **Arva — Avatar 2D Interaktif (ADR-0004):** Persona visual **Agen Pembukuan** berbentuk SVG 2D murni (naga biru-putih dengan headphone dan medali emas `$`) yang memiliki 12 state ekspresi (`greeting`, `processing`, `report_processing`, `analyzing`, `understanding`, `presenting`, `report_success`, `success`, `thanks`, `alert`, `validating`, `sleeping`), tracking kursor mata/kepala, animasi napas/kedip/tidur otomatis 45 detik (*Istirahat Dulu*), reaksi klik dengan koin `$` dan micro-coaching bubble, serta layar pemulihan error ramah.
- **Agen Pembukuan Multi-Step (Vercel AI SDK + Gemini 2.5 Flash):** Orkestrator terpadu lewat tombol **Jalankan Alur Agen** maupun **Command Bar Agen (Bahasa Indonesia)** dengan streaming NDJSON (`agent_runs`, `agent_tool_calls`, dan `audit_logs`) dan sinkronisasi otomatis pasca-keputusan HITL:
  - **13 Tool Otonom:** `extract_source_document`, `list_chart_of_accounts`, `list_source_documents`, `list_journal_entries`, `list_accounting_periods`, `check_duplicate_documents`, `create_draft_journal`, `parse_bank_statement`, `reconcile_bank_mutations`, `detect_ledger_anomalies`, `generate_financial_statements`, `calculate_preliminary_tax`, `search_tax_regulation`.
  - **4 Tool Terkunci Gerbang HITL:** `request_post_journals`, `request_correction_journal`, `request_close_period`, `request_finalize_tax_summary` — secara kode hanya membuat item `PENDING` di **Gerbang Persetujuan** dan tidak pernah memodifikasi **Buku Besar**, **Periode Akuntansi**, atau status final **Ringkasan Pajak** secara langsung.
- **Percakapan Agen Lintas Halaman (`AgentChatDrawer`):** Drawer percakapan multi-turn persisten di PostgreSQL yang dibuka dari **Arva** di seluruh rute workspace (atau dari panel `/dokumen-agen`). Mendukung konteks rute otomatis, unggah lampiran **Dokumen Sumber**, chip pemanggilan tool yang dapat dibuka, kartu **Gerbang Persetujuan** inline (setuju/tolak langsung di dalam percakapan), dan banyak thread percakapan per **Entitas**.
- **Ekstraksi & Pratinjau Dokumen Sumber + Validasi Keamanan:** Unggah nota, faktur, bukti transfer WA, atau CSV/XLSX bank dengan validasi *magic-byte*, penanda akurasi rendah (`< 75%`), modal pratinjau inline (`DocumentPreviewModal` termasuk tampilan berdampingan di **Gerbang Persetujuan**), serta tombol **Muat Sampel Nota & Mutasi BCA**.
- **Kelengkapan Pembukuan SAK EMKM:** Pembuatan **Periode Akuntansi** baru (dengan deteksi tumpang tindih), penambahan kode **Daftar Akun** kustom (validasi duplikasi), **Rekonsiliasi Bank**, deteksi 5 kelas **Anomali**, **Buku Besar** imutabel (trigger PostgreSQL menjamin `Debit = Kredit` dan melarang edit/hapus **Jurnal Terposting**), **Laporan Keuangan** deterministik (*Laba Rugi* & *Neraca Seimbang*), **Ringkasan Pajak** (PPh Final UMKM 0,5% `PP 55/2022` & PPN PKP 11%), sitasi regulasi, dan ekspor server-side **PDF** (`pdf-lib`) & **CSV**.
- **Kesiapan Produksi & Hardening:** Endpoint `/api/health` (latensi database, migrasi terakhir, mode AI), rate limiting terukur (`429`), header CSP & keamanan (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), logging terstruktur, dan error boundary ramah **Arva**.

---

## 2. Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| Frontend & Fullstack Framework | Next.js 15 (App Router), React 19, TypeScript 5 |
| Styling, Tipografi & Motion | Tailwind CSS v4, `Plus Jakarta Sans` & `Roboto` (`next/font/google`), Lucide React, `motion` (Framer Motion v15) |
| Agentic AI & Orkestrasi | Vercel AI SDK (`ai` v4.3), `@ai-sdk/google` (`gemini-2.5-flash`), swappable `GeminiAdapter` dengan retry/timeout & fallback stub deterministik |
| Autentikasi & Isolasi | Dual-Mode `AuthAdapter` (Supabase Auth atau Postgres lokal) + signed HttpOnly cookie **Sesi Sandbox** (`owner_scope`) |
| Database | PostgreSQL 16 (`pg`), 8 migrasi SQL idempoten dengan trigger immutability & balance |
| Penyimpanan Dokumen | Supabase Storage (private bucket, opsional) dengan fallback filesystem lokal (`.local-storage/` atau `/tmp` di Vercel) |
| Validasi & Ekspor | Zod, validasi *magic-byte*, `pdf-lib` (PDF server-side), generator CSV deterministik |
| Kualitas & Pengujian | Biome lint, TypeScript `tsc --noEmit`, Vitest (integration tests terhadap PostgreSQL riil), Playwright (E2E desktop `1440x900` & mobile `390x844`) |

---

## 3. System Prerequisites

- **Node.js** `>= 20`
- **pnpm** `>= 9`
- **PostgreSQL 16** (lokal, Docker, atau Supabase Managed PostgreSQL)
- *(Opsional)* **Google Generative AI API Key** untuk mode live `gemini-2.5-flash` (tanpa API key atau saat `USE_STUB_GEMINI=true`, stub deterministik otomatis aktif)
- *(Opsional)* Proyek **Supabase** (Auth + private Storage bucket `dokumen-sumber` + Managed PostgreSQL) untuk deployment produksi

---

## 4. Environment Variables

Salin `.env.example` menjadi `.env.local` (atau konfigurasi di **Vercel Project Settings → Environment Variables**):

| Variabel | Wajib | Default / Contoh | Keterangan |
| --- | --- | --- | --- |
| `DATABASE_URL` | Ya | `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva` | String koneksi PostgreSQL utama (di Vercel gunakan Supabase Pooler URI) |
| `TEST_DATABASE_URL` | Untuk tes | `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_test` | Database terisolasi untuk Vitest integration test |
| `E2E_DATABASE_URL` | Untuk E2E | `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_e2e` | Database terisolasi untuk Playwright E2E |
| `SESSION_SECRET` | Produksi | *(random 32+ byte hex)* | Kunci HMAC untuk menandatangani cookie **Sesi Sandbox** & sesi lokal |
| `FORCE_LOCAL_AUTH` | Opsional | `false` | Set `true` di dev/CI untuk memakai `AuthAdapter` PostgreSQL lokal |
| `NEXT_PUBLIC_SUPABASE_URL` | Produksi | *(kosong)* | URL proyek Supabase (Auth & Storage) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Produksi | *(kosong)* | Anon key Supabase (untuk Supabase Auth) |
| `SUPABASE_SERVICE_ROLE_KEY` | Produksi | *(kosong)* | Service role key server-side (untuk Supabase Storage & fallback secret) |
| `SUPABASE_STORAGE_BUCKET` | Opsional | `dokumen-sumber` | Nama private bucket Supabase Storage |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Live AI | *(kosong)* | API key Gemini via `@ai-sdk/google` |
| `GEMINI_MODEL` | Opsional | `gemini-2.5-flash` | Model Gemini terpadu untuk OCR, **Agen Pembukuan**, & **Percakapan Agen** |
| `USE_STUB_GEMINI` | Opsional | `true` | Jika `true` (atau API key kosong), stub deterministik aktif |
| `AGENT_RUN_TIMEOUT_MS` | Opsional | `45000` | Batas timeout eksekusi agen (ms) |
| `AGENT_MAX_RETRIES` | Opsional | `2` | Jumlah percobaan ulang untuk kegagalan transien AI |

---

## 5. Getting Started

### Pengembangan Lokal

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

   `pnpm db:migrate` hanya menerapkan 8 migrasi skema SQL. Data sintetis **Sesi Sandbox** di-seed otomatis per pengunjung saat memasuki `/dashboard` (atau dapat direset manual via tombol **Reset Data Demo**).

5. **Jalankan server pengembangan:**

   ```bash
   pnpm dev
   ```

   Buka [http://localhost:3000](http://localhost:3000) (Landing Page) atau [http://localhost:3000/dashboard](http://localhost:3000/dashboard) (**Sesi Sandbox** instan).

6. **Verifikasi seluruh gerbang kualitas:**

   ```bash
   pnpm lint              # Biome lint pada src/ dan tests/
   pnpm typecheck         # Pemeriksaan tipe TypeScript
   pnpm test:integration  # Vitest integration tests (PostgreSQL riil)
   pnpm build             # Build produksi Next.js 15
   pnpm test:e2e          # Playwright E2E (desktop 1440x900 & mobile 390x844)
   ```

### Deployment Produksi (Vercel + Supabase)

1. **Siapkan Supabase:** Buat proyek Supabase baru, jalankan `DATABASE_URL=<direct_or_session_pooler_uri> pnpm db:migrate`, dan buat private Storage bucket bernama `dokumen-sumber`.
2. **Import ke Vercel:** Hubungkan repositori `Rasshqa/Artha-Sarva`. Konfigurasi `vercel.json` sudah siap untuk Next.js 15 di region `sin1` (Singapura, latensi rendah untuk Indonesia/WIB) dengan `maxDuration: 60` detik pada route streaming **Agen Pembukuan** dan **Percakapan Agen**, serta `maxDuration: 30` detik pada route upload/sample-kit/ekspor PDF.
3. **Isi Environment Variables di Vercel:** Set `DATABASE_URL` (Supabase Pooler URI), `SESSION_SECRET` (`openssl rand -hex 32`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=dokumen-sumber`, `FORCE_LOCAL_AUTH=false`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, dan `USE_STUB_GEMINI=false` (atau `true` bila tanpa API key).
4. **Verifikasi deployment:** Pastikan `GET https://<domain-anda>/api/health` mengembalikan HTTP `200` dengan `"status": "ok"`, `"database": { "status": "up" }`, dan `"ai": { "mode": "LIVE" }` (atau `"STUB"`).

---

## 6. Usage Example

Alur lengkap di Artha Sarva:

1. **Jelajahi Landing Page (`/`):** Uji hero **Arva** dan simulasi 4 tahap pipeline, lalu klik **Coba Sesi Sandbox** (langsung ke `/dashboard` tanpa login) atau **Daftar / Masuk** (`/daftar`, `/masuk`) untuk akun persisten.
2. **Kelola Dokumen & Pratinjau:** Buka `/dokumen-agen`, unggah nota/PDF/CSV atau klik **Muat Sampel Nota & Mutasi BCA**, lalu buka **Pratinjau Dokumen Sumber** untuk memeriksa bukti asli di samping hasil ekstraksi OCR.
3. **Gunakan Agen Pembukuan & Percakapan Agen:**
   - Klik **Jalankan Alur Agen** di `/dokumen-agen`, **atau**
   - Klik **Arva** di sudut layar untuk membuka drawer **Percakapan Agen**, tanyakan saldo/laba bersih, lampirkan nota baru, dan setujui/tolak kartu **Gerbang Persetujuan** langsung di dalam percakapan.
4. **Tinjau Gerbang Persetujuan (`/gerbang-persetujuan`):** Periksa bukti, selisih Debit/Kredit, dan aktor pengaju, lalu **Setujui & Posting** (memunculkan stempel `TERPOSTING` dan reaksi **Arva** `thanks`), **Ubah & Setujui**, atau **Tolak** dengan alasan wajib.
5. **Kelola Periode & Daftar Akun (`/jurnal-buku-besar`):** Tambahkan **Periode Akuntansi** baru atau kode **Daftar Akun** kustom sesuai kebutuhan UMKM.
6. **Verifikasi Laporan, Pajak & Jejak Audit (`/laporan-pajak`):** Pastikan **Neraca Seimbang**, tinjau **Ringkasan Pajak** beserta sitasi regulasi, unduh PDF/CSV, dan periksa seluruh catatan aktor & state di **Jejak Audit**.

Contoh verifikasi endpoint kesehatan dan pemanggilan orkestrator:

```bash
# Cek status kesehatan aplikasi, PostgreSQL, migrasi, dan mode AI
curl -s https://<domain-anda>/api/health

# Jalankan Agen Pembukuan secara streaming (gunakan cookie Sesi Sandbox/akun)
curl -N -X POST http://localhost:3000/api/entities/<entity-id>/agent/run \
  -b cookies.txt \
  -H "Content-Type: application/json" \
  -d '{
    "triggerMode": "COMMAND_BAR",
    "instruction": "Hitung Ringkasan Pajak awal dan cari sitasi regulasi PP 55/2022.",
    "stream": true
  }'
```

---

## 7. Demo Credentials

Artha Sarva menggunakan arsitektur **Dual-Mode (ADR-0003)** agar juri maupun voter poster QR dapat langsung mencoba seluruh fitur tanpa dinding login, sekaligus mendukung akun pengguna nyata:

- **Sesi Sandbox (Tanpa Login):**
  - Buka `/` dan klik **Coba Sesi Sandbox** (atau buka `/dashboard` langsung).
  - **Login / Password:** Tidak diperlukan. Setiap browser otomatis mendapat sesi terisolasi selama 24 jam.
  - **Entitas Sintetis (di-seed otomatis per sesi):**
    1. `Warung Kopi Nusantara (Demo)` — Non-PKP, WP Orang Pribadi, PPh Final UMKM 0,5% (`PP 55/2022`)
    2. `CV Dagang Sejahtera Mandiri (Demo)` — PKP, WP Badan, PPN Masukan/Keluaran 11%
- **Akun Produksi (`/daftar` & `/masuk`):**
  - Pengguna dapat membuat akun sendiri dengan peran `Pemilik UMKM` atau `Akuntan KJA` sehingga data tersimpan permanen per akun dan nama asli tercatat pada **Gerbang Persetujuan** serta **Jejak Audit**.
- **Disclaimer Data Sintetis:** Seluruh nama usaha, NPWP, nota belanja, bukti transfer WhatsApp, mutasi rekening BCA, dan angka laporan di dalam **Sesi Sandbox** maupun *Sample Kit* adalah **100% data sintetis/fiktif** untuk demonstrasi dan pengujian. Aplikasi ini tidak terhubung ke rekening bank nyata, data pribadi (PII) riil, maupun sistem pelaporan DJP / e-Faktur / CoreTax.

---

## 8. License & Acknowledgments

- **Lisensi:** MIT License (hak cipta © 2026 Tim Artha Sarva).
- **Standar & Rujukan Publik:**
  - Standar Akuntansi Keuangan Entitas Mikro, Kecil, dan Menengah (**SAK EMKM**) — Ikatan Akuntan Indonesia (IAI).
  - Peraturan Pemerintah No. 55 Tahun 2022 (**PP 55/2022**), Undang-Undang No. 7 Tahun 2021 (**UU HPP**), dan **PMK No. 18/PMK.03/2021**.
- **Ucapan Terima Kasih:** Disusun untuk **Tech League 2026** menggunakan ekosistem open-source Next.js, React, PostgreSQL, Tailwind CSS, Motion, Vercel AI SDK, Google Gemini, `pdf-lib`, Biome, Vitest, dan Playwright.

---

## 9. Team & Competition Info

- **Proyek:** Artha Sarva — *Agentic Human-in-the-Loop Accounting Workspace for Indonesian UMKM & KJA*
- **Ajang:** Tech League 2026 (Preliminary Code Freeze: 6 Januari 2027, 23:59 WIB)
- **Repositori:** [github.com/Rasshqa/Artha-Sarva](https://github.com/Rasshqa/Artha-Sarva)
- **Kesesuaian Dokumen:** [GLOSSARY.md](GLOSSARY.md) • [DESIGN.md](DESIGN.md) • [ADR-0001](docs/adr/0001-immutable-ledger-with-code-enforced-hitl.md) • [ADR-0003](docs/adr/0003-dual-mode-auth-and-isolated-demo-sandbox.md) • [ADR-0004](docs/adr/0004-code-built-2d-avatar-and-expressive-motion.md)
