# Artha Sarva

Domain vocabulary for Artha Sarva, an agentic human-in-the-loop accounting workspace for Indonesian UMKM and KJA accountants following SAK EMKM.

## Entitas & Struktur Akun

**Entitas**:
A single UMKM business whose books are managed inside Artha Sarva, including its tax status (Non-PKP or PKP) and accounting periods.
_Avoid_: Company, client, tenant, workspace, organization

**Daftar Akun**:
The structured SAK EMKM Chart of Accounts belonging to an **Entitas**, categorizing every balance into Aset, Liabilitas, Ekuitas, Pendapatan, or Beban.
_Avoid_: COA, account list, categories

**Periode Akuntansi**:
A bounded fiscal month or reporting window for an **Entitas** that progresses from *Terbuka* (open) to *Tutup Buku* (closed and locked).
_Avoid_: Month, cycle, fiscal range

**Sesi Sandbox**:
A temporary, isolated demonstration workspace pre-seeded with synthetic **Entitas** that lets visitors test Artha Sarva without creating an account and without affecting other visitors' data.
_Avoid_: Global demo, shared guest account, public demo DB

## Dokumen & Pencatatan Jurnal

**Dokumen Sumber**:
Any raw financial evidence ingested into the system—such as receipt photos, vendor invoices, WhatsApp transfer screenshots, or bank mutation files—before accounting entries are posted.
_Avoid_: Attachment, upload, raw file, proof

**Draf Jurnal**:
An unposted, editable double-entry journal proposal (`Debit = Kredit`) created by the **Agen Pembukuan** or a human accountant awaiting verification.
_Avoid_: Pending transaction, temp entry, unconfirmed journal

**Jurnal Terposting**:
An immutable, balanced double-entry record committed to the general ledger (**Buku Besar**) after passing a **Gerbang Persetujuan**. It can never be silently edited or deleted.
_Avoid_: Transaction, entry, confirmed record

**Jurnal Koreksi**:
A new **Jurnal Terposting** that reverses or adjusts an earlier **Jurnal Terposting** to fix an error or **Anomali** while preserving historical integrity.
_Avoid_: Edit, undo, delete, overwrite

**Buku Besar**:
The append-only general ledger of all **Jurnal Terposting** for an **Entitas**, serving as the single source of truth for **Laporan Keuangan**.
_Avoid_: Database, transaction list, ledger table

## Rekonsiliasi & Anomali

**Mutasi Bank**:
An individual debit or credit line imported from an **Entitas**'s bank statement (CSV, Excel, or PDF).
_Avoid_: Bank row, statement item, bank transaction

**Rekonsiliasi Bank**:
The process of matching **Mutasi Bank** lines against **Jurnal Terposting** (or **Draf Jurnal**) on kas/bank accounts to confirm completeness and surface discrepancies.
_Avoid_: Matching, bank sync, cross-check

**Anomali**:
A flagged accounting risk—such as a duplicate **Dokumen Sumber**, unmatched **Mutasi Bank**, unbalanced entry, or unusual spending pattern—that requires human inspection.
_Avoid_: Error, bug, warning, issue

## Agen AI & Kendali Manusia

**Agen Pembukuan**:
The autonomous AI agent that decomposes accounting instructions into sub-tasks, invokes read/analysis/drafting tools, and escalates state-mutating actions to a **Gerbang Persetujuan**.
_Avoid_: Chatbot, AI assistant, bot, LLM

**Gerbang Persetujuan**:
A mandatory human-in-the-loop checkpoint where an accountant reviews the **Agen Pembukuan**'s proposal, evidence, and diff, then explicitly approves, edits, or rejects it before permanent execution.
_Avoid_: Confirmation popup, modal, review page

**Jejak Audit**:
An immutable chronological log recording every **Agen Pembukuan** tool call, **Gerbang Persetujuan** decision, actor, timestamp, rationale, and before/after state.
_Avoid_: Activity log, history, system logs

**Percakapan Agen**:
A persistent multi-turn conversation thread between a human user and the **Agen Pembukuan** scoped to one **Entitas**, supporting live ledger queries, **Dokumen Sumber** ingestion, autonomous tool execution, and inline **Gerbang Persetujuan** cards.
_Avoid_: Chatbot, live chat, AI chat, message box

**Arva**:
The interactive 2D mascot and visual persona of the **Agen Pembukuan** (a blue-and-white dragon wearing headphones and a gold `$` medallion) that reacts to real-time accounting states and guides UMKM users.
_Avoid_: Bot icon, virtual assistant, decorative sticker

## Pelaporan & Pajak

**Laporan Keuangan**:
The SAK EMKM financial outputs—specifically *Laporan Laba Rugi* and *Laporan Posisi Keuangan (Neraca)*—computed deterministically from the **Buku Besar**.
_Avoid_: Financial dashboard, summary, analytics

**Ringkasan Pajak**:
A preliminary Indonesian tax calculation (PPh Final UMKM 0,5% or PPN Masukan/Keluaran) linked to cited regulatory references, requiring human approval before finalization.
_Avoid_: Tax filing, e-Faktur, SPT
