import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/db/pool";
import { runMigrations } from "@/db/migrate";
import { DEMO_ENTITY_IDS } from "@/db/seed";
import { getEntityContext, listEntities } from "@/services/entities";
import { listAuditLogs } from "@/services/audit";
import { uploadAndExtractSourceDocument } from "@/services/documents";
import {
  LedgerError,
  createDraftJournal,
  decideApprovalRequest,
  deleteDraftJournal,
  getJournalEntry,
  listApprovalRequests,
  listJournalEntries,
  requestClosePeriod,
  requestCorrectionJournal,
  submitJournalForApproval,
  updateDraftJournal,
} from "@/services/ledger";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_test";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

describe("Immutable Buku Besar, Draf Jurnal, Gerbang Persetujuan & Jejak Audit (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await query("DELETE FROM entities");
    await listEntities(); // triggers auto-seed of both demo Entitas + baseline Buku Besar
  });

  afterAll(async () => {
    await closePool();
  });

  async function getDemoNonPkpSetup() {
    const ctx = await getEntityContext(DEMO_ENTITY_IDS.NON_PKP);
    if (!ctx) throw new Error("Demo Non-PKP context missing");
    const byCode = new Map(ctx.accounts.map((a) => [a.code, a]));
    return {
      entityId: ctx.entity.id,
      period: ctx.periods[0],
      kas: byCode.get("1110")!,
      bank: byCode.get("1120")!,
      pendapatan: byCode.get("4110")!,
      bebanPerlengkapan: byCode.get("5240")!,
      bebanTransport: byCode.get("5250")!,
      ctx,
    };
  }

  it("seeds balanced baseline Jurnal Terposting and Jejak Audit for both demo Entitas", async () => {
    const nonPkpCtx = await getEntityContext(DEMO_ENTITY_IDS.NON_PKP);
    const pkpCtx = await getEntityContext(DEMO_ENTITY_IDS.PKP);

    expect(nonPkpCtx!.pendingApprovalCount).toBe(0);
    expect(nonPkpCtx!.cashBalance).toBe(46250000);
    expect(pkpCtx!.cashBalance).toBe(95900000);

    const nonPkpEntries = await listJournalEntries(
      DEMO_ENTITY_IDS.NON_PKP,
      "POSTED",
    );
    expect(nonPkpEntries.length).toBe(4);
    for (const entry of nonPkpEntries) {
      expect(entry.totalDebit).toBeGreaterThan(0);
      expect(entry.totalDebit).toBe(entry.totalCredit);
    }

    const logs = await listAuditLogs(DEMO_ENTITY_IDS.NON_PKP);
    expect(logs.length).toBeGreaterThanOrEqual(4);
  });

  it("creates, edits, and deletes balanced Draf Jurnal and rejects unbalanced drafts or cross-entity accounts", async () => {
    const { entityId, period, kas, bebanPerlengkapan, bebanTransport } =
      await getDemoNonPkpSetup();

    // Unbalanced draft rejected
    await expect(
      createDraftJournal(entityId, {
        periodId: period.id,
        entryDate: "2026-12-18",
        description: "Jurnal tidak seimbang",
        lines: [
          { accountId: bebanPerlengkapan.id, debit: 250000, credit: 0 },
          { accountId: kas.id, debit: 0, credit: 200000 },
        ],
      }),
    ).rejects.toThrow(/tidak seimbang/i);

    // Cross-entity account rejected
    const pkpCtx = await getEntityContext(DEMO_ENTITY_IDS.PKP);
    const pkpAccount = pkpCtx!.accounts[0];
    await expect(
      createDraftJournal(entityId, {
        periodId: period.id,
        entryDate: "2026-12-18",
        description: "Akun lintas entitas",
        lines: [
          { accountId: pkpAccount.id, debit: 100000, credit: 0 },
          { accountId: kas.id, debit: 0, credit: 100000 },
        ],
      }),
    ).rejects.toThrow(LedgerError);

    // Cross-entity sourceDocumentId rejected with 400
    const pkpDoc = await uploadAndExtractSourceDocument(DEMO_ENTITY_IDS.PKP, {
      fileName: "pkp-only-receipt.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Nota PKP\nTanggal: 2026-12-18\nTotal: Rp 100.000"),
      documentType: "RECEIPT",
    });
    await expect(
      createDraftJournal(entityId, {
        periodId: period.id,
        entryDate: "2026-12-18",
        description: "Dokumen lintas entitas",
        sourceDocumentId: pkpDoc.id,
        lines: [
          { accountId: bebanPerlengkapan.id, debit: 100000, credit: 0 },
          { accountId: kas.id, debit: 0, credit: 100000 },
        ],
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    // Valid draft created
    const draft = await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-18",
      description: "Pembelian gelas cup & sedotan",
      rationale: "Stok kemasan harian",
      lines: [
        {
          accountId: bebanPerlengkapan.id,
          debit: 350000,
          credit: 0,
          memo: "Cup kertas 500 pcs",
        },
        {
          accountId: kas.id,
          debit: 0,
          credit: 350000,
          memo: "Bayar tunai kas kecil",
        },
      ],
    });
    expect(draft.status).toBe("DRAFT");
    expect(draft.totalDebit).toBe(350000);
    expect(draft.totalCredit).toBe(350000);

    // Edit draft
    const updated = await updateDraftJournal(entityId, draft.id, {
      entryDate: "2026-12-19",
      description: "Biaya pengiriman & kemasan kedai",
      rationale: "Diperbarui sesuai nota",
      lines: [
        { accountId: bebanTransport.id, debit: 400000, credit: 0 },
        { accountId: kas.id, debit: 0, credit: 400000 },
      ],
    });
    expect(updated.description).toBe("Biaya pengiriman & kemasan kedai");
    expect(updated.totalDebit).toBe(400000);

    // Delete draft
    await deleteDraftJournal(entityId, draft.id);
    expect(await getJournalEntry(entityId, draft.id)).toBeNull();
  });

  it("enforces Gerbang Persetujuan Approve, Edit & Approve, and Reject (with mandatory reason) + Jejak Audit", async () => {
    const { entityId, period, kas, bank, pendapatan, bebanPerlengkapan } =
      await getDemoNonPkpSetup();

    // 1) APPROVE flow
    const draft1 = await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-20",
      description: "Penjualan katering kopi kantor",
      lines: [
        { accountId: bank.id, debit: 2500000, credit: 0 },
        { accountId: pendapatan.id, debit: 0, credit: 2500000 },
      ],
    });

    const req1 = await submitJournalForApproval(entityId, draft1.id, {
      requestedBy: "Akuntan Rina",
      rationale: "Sesuai bukti transfer masuk BCA",
    });
    expect(req1.status).toBe("PENDING");
    expect(req1.requestType).toBe("POST_JOURNAL");

    // Sidebar pending count reflects pending request
    const ctxWhilePending = await getEntityContext(entityId);
    expect(ctxWhilePending!.pendingApprovalCount).toBe(1);

    // Cannot edit or delete while PENDING_APPROVAL
    await expect(deleteDraftJournal(entityId, draft1.id)).rejects.toThrow(
      LedgerError,
    );

    const approved1 = await decideApprovalRequest(entityId, req1.id, {
      decision: "APPROVE",
      actor: "Partner KJA Budi",
      reason: "Bukti transfer terverifikasi",
    });
    expect(approved1.status).toBe("APPROVED");
    expect(approved1.journalEntry!.status).toBe("POSTED");
    expect(approved1.journalEntry!.postedBy).toBe("Partner KJA Budi");

    const ctxAfterApprove = await getEntityContext(entityId);
    expect(ctxAfterApprove!.pendingApprovalCount).toBe(0);
    expect(ctxAfterApprove!.cashBalance).toBe(46250000 + 2500000);

    // 2) EDIT_AND_APPROVE flow
    const draft2 = await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-21",
      description: "Pembelian tisu & pembersih (estimasi)",
      lines: [
        { accountId: bebanPerlengkapan.id, debit: 150000, credit: 0 },
        { accountId: kas.id, debit: 0, credit: 150000 },
      ],
    });
    const req2 = await submitJournalForApproval(entityId, draft2.id, {
      requestedBy: "Agen Pembukuan",
    });

    const editedApproved = await decideApprovalRequest(entityId, req2.id, {
      decision: "EDIT_AND_APPROVE",
      actor: "Partner KJA Budi",
      reason: "Nominal disesuaikan dengan struk asli Rp 175.000",
      editedJournal: {
        description: "Pembelian tisu & pembersih (sesuai struk)",
        lines: [
          { accountId: bebanPerlengkapan.id, debit: 175000, credit: 0 },
          { accountId: kas.id, debit: 0, credit: 175000 },
        ],
      },
    });
    expect(editedApproved.status).toBe("EDITED_AND_APPROVED");
    expect(editedApproved.journalEntry!.status).toBe("POSTED");
    expect(editedApproved.journalEntry!.totalDebit).toBe(175000);

    // 3) REJECT flow (mandatory reason)
    const draft3 = await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-22",
      description: "Beban pribadi pemilik (salah klasifikasi)",
      lines: [
        { accountId: bebanPerlengkapan.id, debit: 500000, credit: 0 },
        { accountId: kas.id, debit: 0, credit: 500000 },
      ],
    });
    const req3 = await submitJournalForApproval(entityId, draft3.id);

    await expect(
      decideApprovalRequest(entityId, req3.id, {
        decision: "REJECT",
        actor: "Partner KJA Budi",
        reason: "  ",
      }),
    ).rejects.toThrow(/Alasan penolakan wajib/i);

    const postedCountBeforeReject = (
      await listJournalEntries(entityId, "POSTED")
    ).length;

    const rejected3 = await decideApprovalRequest(entityId, req3.id, {
      decision: "REJECT",
      actor: "Partner KJA Budi",
      reason: "Pengeluaran pribadi harus dicatat sebagai Prive, bukan Beban",
    });
    expect(rejected3.status).toBe("REJECTED");
    expect(rejected3.journalEntry!.status).toBe("REJECTED");

    // Buku Besar untouched on reject
    const postedCountAfterReject = (
      await listJournalEntries(entityId, "POSTED")
    ).length;
    expect(postedCountAfterReject).toBe(postedCountBeforeReject);

    // Verify Jejak Audit recorded all submissions and decisions
    const logs = await listAuditLogs(entityId);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain("SUBMIT_POST_JOURNAL_APPROVAL");
    expect(actions).toContain("APPROVED_POST_JOURNAL");
    expect(actions).toContain("EDITED_AND_APPROVED_POST_JOURNAL");
    expect(actions).toContain("REJECT_POST_JOURNAL");
  });

  it("blocks silent edits/deletes of Jurnal Terposting and Jejak Audit at BOTH service and Postgres trigger level, and supports Jurnal Koreksi", async () => {
    const { entityId, period, kas, bebanPerlengkapan } =
      await getDemoNonPkpSetup();

    const postedEntries = await listJournalEntries(entityId, "POSTED");
    const targetPosted = postedEntries[0];

    // Service-level blocks
    await expect(
      updateDraftJournal(entityId, targetPosted.id, {
        entryDate: targetPosted.entryDate,
        description: "Coba ubah diam-diam",
        lines: [
          { accountId: bebanPerlengkapan.id, debit: 100000, credit: 0 },
          { accountId: kas.id, debit: 0, credit: 100000 },
        ],
      }),
    ).rejects.toThrow(/permanen/i);

    await expect(
      deleteDraftJournal(entityId, targetPosted.id),
    ).rejects.toThrow(/permanen/i);

    // Database trigger-level blocks on journal_entries
    await expect(
      query("UPDATE journal_entries SET description = 'HACK' WHERE id = $1", [
        targetPosted.id,
      ]),
    ).rejects.toThrow(/permanen/i);

    await expect(
      query("DELETE FROM journal_entries WHERE id = $1", [targetPosted.id]),
    ).rejects.toThrow(/permanen/i);

    // Database trigger-level blocks on journal_lines of POSTED entry
    const postedLine = targetPosted.lines[0];
    await expect(
      query("UPDATE journal_lines SET debit = 999999 WHERE id = $1", [
        postedLine.id,
      ]),
    ).rejects.toThrow(/Jurnal Terposting/i);

    await expect(
      query("DELETE FROM journal_lines WHERE id = $1", [postedLine.id]),
    ).rejects.toThrow(/Jurnal Terposting/i);

    // Database trigger-level block on direct INSERT with POSTED status
    await expect(
      query(
        `INSERT INTO journal_entries (entity_id, period_id, entry_number, entry_date, description, status)
         VALUES ($1, $2, 'JRN-BYPASS-0001', '2026-12-20', 'Bypass langsung', 'POSTED')`,
        [entityId, period.id],
      ),
    ).rejects.toThrow(/Gerbang Persetujuan/i);

    // Database trigger-level block on posting an unbalanced entry
    const rawDraftRes = await query<{ id: string }>(
      `INSERT INTO journal_entries (entity_id, period_id, entry_number, entry_date, description, status)
       VALUES ($1, $2, 'JRN-UNBAL-0001', '2026-12-20', 'Unbalanced DB test', 'DRAFT')
       RETURNING id`,
      [entityId, period.id],
    );
    const rawDraftId = rawDraftRes.rows[0].id;
    await query(
      `INSERT INTO journal_lines (journal_entry_id, entity_id, account_id, line_no, debit, credit)
       VALUES ($1, $2, $3, 1, 500000, 0), ($1, $2, $4, 2, 0, 300000)`,
      [rawDraftId, entityId, bebanPerlengkapan.id, kas.id],
    );
    await expect(
      query("UPDATE journal_entries SET status = 'POSTED' WHERE id = $1", [
        rawDraftId,
      ]),
    ).rejects.toThrow(/tidak seimbang/i);

    // Database trigger-level block on audit_logs UPDATE & DELETE
    const logs = await listAuditLogs(entityId);
    const firstLog = logs[0];
    await expect(
      query("UPDATE audit_logs SET rationale = 'TAMPERED' WHERE id = $1", [
        firstLog.id,
      ]),
    ).rejects.toThrow(/Jejak Audit/i);
    await expect(
      query("DELETE FROM audit_logs WHERE id = $1", [firstLog.id]),
    ).rejects.toThrow(/Jejak Audit/i);

    // Legitimate correction via Jurnal Koreksi through Gerbang Persetujuan
    const reversedLines = targetPosted.lines.map((l) => ({
      accountId: l.accountId,
      debit: l.credit,
      credit: l.debit,
      memo: `Pembalikan ${targetPosted.entryNumber}`,
    }));

    const corrApproval = await requestCorrectionJournal(
      entityId,
      targetPosted.id,
      {
        entryDate: "2026-12-23",
        description: `Jurnal Koreksi pembalikan ${targetPosted.entryNumber}`,
        rationale: "Koreksi nominal sewa sesuai invoice revisi",
        requestedBy: "Akuntan Rina",
        lines: reversedLines,
      },
    );
    expect(corrApproval.requestType).toBe("CORRECTION_JOURNAL");
    expect(corrApproval.journalEntry!.reversesEntryId).toBe(targetPosted.id);
    expect(corrApproval.journalEntry!.reversesEntryNumber).toBe(
      targetPosted.entryNumber,
    );

    const corrDecided = await decideApprovalRequest(entityId, corrApproval.id, {
      decision: "APPROVE",
      actor: "Partner KJA Budi",
      reason: "Koreksi sesuai dokumen revisi",
    });
    expect(corrDecided.status).toBe("APPROVED");
    expect(corrDecided.journalEntry!.status).toBe("POSTED");
    expect(corrDecided.journalEntry!.sourceType).toBe("CORRECTION");
    expect(corrDecided.journalEntry!.reversesEntryId).toBe(targetPosted.id);

    // Original posted entry remains completely intact
    const originalStillIntact = await getJournalEntry(entityId, targetPosted.id);
    expect(originalStillIntact!.status).toBe("POSTED");
    expect(originalStillIntact!.totalDebit).toBe(targetPosted.totalDebit);
  });

  it("locks Periode Akuntansi via Tutup Buku approval and rejects subsequent postings at both service and DB level", async () => {
    const { entityId, period, kas, bebanPerlengkapan } =
      await getDemoNonPkpSetup();

    // Prepare a pending journal BEFORE closing the period to prove posting it AFTER close is blocked
    const pendingDraft = await createDraftJournal(entityId, {
      periodId: period.id,
      entryDate: "2026-12-28",
      description: "Jurnal terlambat setelah tutup buku",
      lines: [
        { accountId: bebanPerlengkapan.id, debit: 120000, credit: 0 },
        { accountId: kas.id, debit: 0, credit: 120000 },
      ],
    });
    const pendingJournalApproval = await submitJournalForApproval(
      entityId,
      pendingDraft.id,
    );

    // Submit Tutup Buku request via Gerbang Persetujuan
    const closeReq = await requestClosePeriod(entityId, period.id, {
      requestedBy: "Akuntan Rina",
      rationale: "Seluruh transaksi Desember 2026 telah direkonsiliasi",
    });
    expect(closeReq.requestType).toBe("CLOSE_PERIOD");
    expect(closeReq.status).toBe("PENDING");

    // Duplicate Tutup Buku request while pending is blocked
    await expect(
      requestClosePeriod(entityId, period.id, {
        rationale: "Pengajuan ganda",
      }),
    ).rejects.toThrow(LedgerError);

    // Approve Tutup Buku
    const closed = await decideApprovalRequest(entityId, closeReq.id, {
      decision: "APPROVE",
      actor: "Partner KJA Budi",
      reason: "Siap tutup buku akhir tahun",
    });
    expect(closed.status).toBe("APPROVED");
    expect(closed.period!.status).toBe("TUTUP_BUKU");
    expect(closed.period!.closedAt).not.toBeNull();

    // Creating a new draft in the closed period is blocked
    await expect(
      createDraftJournal(entityId, {
        periodId: period.id,
        entryDate: "2026-12-29",
        description: "Coba input di periode tutup buku",
        lines: [
          { accountId: bebanPerlengkapan.id, debit: 50000, credit: 0 },
          { accountId: kas.id, debit: 0, credit: 50000 },
        ],
      }),
    ).rejects.toThrow(/Tutup Buku/i);

    // Approving the previously pending journal into the now-closed period is blocked
    await expect(
      decideApprovalRequest(entityId, pendingJournalApproval.id, {
        decision: "APPROVE",
        actor: "Partner KJA Budi",
      }),
    ).rejects.toThrow(/Tutup Buku/i);

    // Even direct SQL UPDATE to POSTED in a closed period is blocked by Postgres trigger
    await expect(
      query("UPDATE journal_entries SET status = 'POSTED' WHERE id = $1", [
        pendingDraft.id,
      ]),
    ).rejects.toThrow(/Tutup Buku/i);

    const { requests } = await listApprovalRequests(entityId);
    expect(requests.some((r) => r.requestType === "CLOSE_PERIOD" && r.status === "APPROVED")).toBe(
      true,
    );
  });
});
