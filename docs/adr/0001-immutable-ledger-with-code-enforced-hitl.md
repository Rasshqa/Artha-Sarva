# Immutable Double-Entry Ledger with Code-Enforced HITL Approval Gates

Artha Sarva stores all posted accounting records in an append-only double-entry **Buku Besar** (`Debit = Kredit`) and enforces **Gerbang Persetujuan** checkpoints in backend application code rather than in LLM system prompts. The **Agen Pembukuan** can autonomously inspect **Dokumen Sumber**, create **Draf Jurnal**, run **Rekonsiliasi Bank**, flag **Anomali**, and compute **Ringkasan Pajak**, but cannot directly post to **Buku Besar**, edit/delete **Jurnal Terposting**, close a **Periode Akuntansi**, or finalize tax summaries; those four actions only create pending approval requests executed transactionally after explicit human sign-off.

## Considered Options

- **Prompt-only HITL ("ask the user before mutating"):** Rejected because prompt instructions can be bypassed by model drift or edge-case tool chaining, failing both accounting auditability and Tech League's strict HITL rubric.
- **Editable/deletable ledger entries:** Rejected because Indonesian accounting standards (SAK EMKM) and survey respondents explicitly flag silent edits/deletions of recorded transactions as the highest-risk failure mode; corrections must use **Jurnal Koreksi** with a full **Jejak Audit**.

## Consequences

- Every state-mutating workflow requires two phases: agent proposal (`approval_requests` row with diff & evidence) and deterministic transactional commit upon human `APPROVE`.
- All **Laporan Keuangan** are computed deterministically from **Jurnal Terposting**, eliminating LLM arithmetic hallucinations in financial statements.
