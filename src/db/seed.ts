import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type {
  AccountCategory,
  NormalBalance,
  TaxStatus,
  TaxpayerType,
} from "@/types/domain";
import { ensureMigrated } from "./migrate";
import { query, withTransaction } from "./pool";

export const DEFAULT_DEMO_OWNER_SCOPE = "demo:legacy";
export const SANDBOX_TTL_HOURS = 24;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanupAtMs = 0;

export interface AccountTemplate {
  code: string;
  name: string;
  category: AccountCategory;
  normalBalance: NormalBalance;
  isCashOrBank?: boolean;
}

export const DEMO_ENTITY_IDS = {
  NON_PKP: "11111111-1111-4111-8111-111111111111",
  PKP: "22222222-2222-4222-8222-222222222222",
} as const;

export const DEFAULT_PERIOD = {
  label: "Desember 2026",
  startDate: "2026-12-01",
  endDate: "2026-12-31",
} as const;

const SAK_EMKM_BASE_ACCOUNTS: AccountTemplate[] = [
  // ASET
  { code: "1110", name: "Kas Kecil", category: "ASET", normalBalance: "DEBIT", isCashOrBank: true },
  { code: "1120", name: "Bank BCA Operasional", category: "ASET", normalBalance: "DEBIT", isCashOrBank: true },
  { code: "1130", name: "Piutang Usaha", category: "ASET", normalBalance: "DEBIT" },
  { code: "1150", name: "Persediaan Barang Dagang / Bahan Baku", category: "ASET", normalBalance: "DEBIT" },
  { code: "1210", name: "Peralatan Usaha", category: "ASET", normalBalance: "DEBIT" },
  { code: "1220", name: "Akumulasi Penyusutan Peralatan", category: "ASET", normalBalance: "CREDIT" },

  // LIABILITAS
  { code: "2110", name: "Utang Usaha", category: "LIABILITAS", normalBalance: "CREDIT" },
  { code: "2130", name: "Utang Pajak PPh Final UMKM", category: "LIABILITAS", normalBalance: "CREDIT" },
  { code: "2140", name: "Beban Yang Masih Harus Dibayar", category: "LIABILITAS", normalBalance: "CREDIT" },

  // EKUITAS
  { code: "3110", name: "Modal Disetor Pemilik", category: "EKUITAS", normalBalance: "CREDIT" },
  { code: "3120", name: "Saldo Laba (Laba Ditahan)", category: "EKUITAS", normalBalance: "CREDIT" },
  { code: "3130", name: "Prive Pemilik", category: "EKUITAS", normalBalance: "DEBIT" },

  // PENDAPATAN
  { code: "4110", name: "Pendapatan Penjualan Utama", category: "PENDAPATAN", normalBalance: "CREDIT" },
  { code: "4120", name: "Pendapatan Jasa / Lain-lain", category: "PENDAPATAN", normalBalance: "CREDIT" },

  // BEBAN
  { code: "5110", name: "Beban Pokok Penjualan (HPP)", category: "BEBAN", normalBalance: "DEBIT" },
  { code: "5210", name: "Beban Gaji & Upah", category: "BEBAN", normalBalance: "DEBIT" },
  { code: "5220", name: "Beban Sewa Tempat", category: "BEBAN", normalBalance: "DEBIT" },
  { code: "5230", name: "Beban Listrik, Air & Internet", category: "BEBAN", normalBalance: "DEBIT" },
  { code: "5240", name: "Beban Perlengkapan & Operasional", category: "BEBAN", normalBalance: "DEBIT" },
  { code: "5250", name: "Beban Transportasi & Pengiriman", category: "BEBAN", normalBalance: "DEBIT" },
  { code: "5260", name: "Beban Administrasi Bank", category: "BEBAN", normalBalance: "DEBIT" },
  { code: "5290", name: "Beban Pajak PPh Final UMKM", category: "BEBAN", normalBalance: "DEBIT" },
];

const PKP_TAX_ACCOUNTS: AccountTemplate[] = [
  { code: "1140", name: "PPN Masukan", category: "ASET", normalBalance: "DEBIT" },
  { code: "2120", name: "PPN Keluaran", category: "LIABILITAS", normalBalance: "CREDIT" },
];

export function getSakEmkmTemplate(taxStatus: TaxStatus): AccountTemplate[] {
  const list =
    taxStatus === "PKP"
      ? [...SAK_EMKM_BASE_ACCOUNTS, ...PKP_TAX_ACCOUNTS]
      : [...SAK_EMKM_BASE_ACCOUNTS];
  return list.sort((a, b) => a.code.localeCompare(b.code));
}

export interface DemoEntitySeed {
  id: string;
  name: string;
  taxStatus: TaxStatus;
  taxpayerType: TaxpayerType;
  businessType: string;
  npwp: string;
}

export const DEMO_ENTITIES: DemoEntitySeed[] = [
  {
    id: DEMO_ENTITY_IDS.NON_PKP,
    name: "Warung Kopi Nusantara (Demo)",
    taxStatus: "NON_PKP",
    taxpayerType: "ORANG_PRIBADI",
    businessType: "Kedai Kopi & Kuliner (F&B)",
    npwp: "09.111.222.3-404.000",
  },
  {
    id: DEMO_ENTITY_IDS.PKP,
    name: "CV Dagang Sejahtera Mandiri (Demo)",
    taxStatus: "PKP",
    taxpayerType: "BADAN",
    businessType: "Perdagangan Umum & Distribusi",
    npwp: "02.888.999.4-505.000",
  },
];

export async function seedEntityDefaults(
  client: PoolClient,
  entityId: string,
  taxStatus: TaxStatus,
): Promise<void> {
  const accounts = getSakEmkmTemplate(taxStatus);
  for (const acc of accounts) {
    await client.query(
      `INSERT INTO chart_of_accounts (entity_id, code, name, category, normal_balance, is_cash_or_bank)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (entity_id, code) DO NOTHING`,
      [
        entityId,
        acc.code,
        acc.name,
        acc.category,
        acc.normalBalance,
        Boolean(acc.isCashOrBank),
      ],
    );
  }

  await client.query(
    `INSERT INTO accounting_periods (entity_id, label, start_date, end_date, status)
     VALUES ($1, $2, $3, $4, 'TERBUKA')
     ON CONFLICT (entity_id, start_date, end_date) DO NOTHING`,
    [entityId, DEFAULT_PERIOD.label, DEFAULT_PERIOD.startDate, DEFAULT_PERIOD.endDate],
  );
}

interface SeedJournalEntrySpec {
  entryNumber: string;
  entryDate: string;
  description: string;
  rationale: string;
  lines: Array<{
    accountCode: string;
    debit: number;
    credit: number;
    memo: string;
  }>;
}

const DEMO_LEDGER_SEEDS: Record<TaxStatus, SeedJournalEntrySpec[]> = {
  NON_PKP: [
    {
      entryNumber: "JRN-202612-0001",
      entryDate: "2026-12-01",
      description: "Setoran modal awal & saldo kas/bank operasional kedai",
      rationale: "Saldo awal periode Desember 2026 untuk Warung Kopi Nusantara (Demo)",
      lines: [
        { accountCode: "1120", debit: 35000000, credit: 0, memo: "Saldo awal rekening operasional BCA" },
        { accountCode: "1110", debit: 5000000, credit: 0, memo: "Dana kas kecil harian kedai" },
        { accountCode: "1210", debit: 18000000, credit: 0, memo: "Mesin espresso, grinder & peralatan bar" },
        { accountCode: "3110", debit: 0, credit: 58000000, memo: "Modal disetor pemilik UMKM" },
      ],
    },
    {
      entryNumber: "JRN-202612-0002",
      entryDate: "2026-12-05",
      description: "Pembelian bahan baku biji kopi, susu & sirup",
      rationale: "Pengadaan bahan baku produksi minuman minggu ke-1",
      lines: [
        { accountCode: "5110", debit: 6500000, credit: 0, memo: "Pembelian biji kopi arabika & susu segar" },
        { accountCode: "1120", debit: 0, credit: 6500000, memo: "Transfer BCA ke pemasok bahan baku" },
      ],
    },
    {
      entryNumber: "JRN-202612-0003",
      entryDate: "2026-12-10",
      description: "Pendapatan penjualan kedai kopi minggu 1–2",
      rationale: "Rekap penjualan kasir tunai dan settlement QRIS",
      lines: [
        { accountCode: "1120", debit: 14500000, credit: 0, memo: "Settlement QRIS masuk rekening BCA" },
        { accountCode: "1110", debit: 4000000, credit: 0, memo: "Penerimaan tunai kasir kedai" },
        { accountCode: "4110", debit: 0, credit: 18500000, memo: "Penjualan minuman & makanan kedai" },
      ],
    },
    {
      entryNumber: "JRN-202612-0004",
      entryDate: "2026-12-15",
      description: "Pembayaran sewa tempat & utilitas listrik/air Desember 2026",
      rationale: "Biaya operasional tetap bulanan kedai",
      lines: [
        { accountCode: "5220", debit: 4500000, credit: 0, memo: "Sewa ruko kedai Desember 2026" },
        { accountCode: "5230", debit: 1250000, credit: 0, memo: "Tagihan PLN, PDAM & internet kedai" },
        { accountCode: "1120", debit: 0, credit: 5750000, memo: "Pembayaran via transfer Bank BCA" },
      ],
    },
  ],
  PKP: [
    {
      entryNumber: "JRN-202612-0001",
      entryDate: "2026-12-01",
      description: "Saldo awal modal, kas bank & persediaan dagang CV",
      rationale: "Saldo awal periode Desember 2026 untuk CV Dagang Sejahtera Mandiri (Demo)",
      lines: [
        { accountCode: "1120", debit: 85000000, credit: 0, memo: "Saldo awal Bank BCA Operasional" },
        { accountCode: "1150", debit: 35000000, credit: 0, memo: "Stok persediaan barang dagang awal" },
        { accountCode: "3110", debit: 0, credit: 120000000, memo: "Modal disetor sekutu CV" },
      ],
    },
    {
      entryNumber: "JRN-202612-0002",
      entryDate: "2026-12-06",
      description: "Pembelian barang dagang dari pemasok PKP (termasuk PPN Masukan 11%)",
      rationale: "Faktur pembelian grosir dengan Faktur Pajak Masukan 11%",
      lines: [
        { accountCode: "5110", debit: 20000000, credit: 0, memo: "DPP pembelian barang dagang" },
        { accountCode: "1140", debit: 2200000, credit: 0, memo: "PPN Masukan 11% dapat dikreditkan" },
        { accountCode: "1120", debit: 0, credit: 22200000, memo: "Transfer Bank BCA ke pemasok" },
      ],
    },
    {
      entryNumber: "JRN-202612-0003",
      entryDate: "2026-12-12",
      description: "Penjualan distribusi B2B (termasuk PPN Keluaran 11%)",
      rationale: "Penjualan barang dagang ke pelanggan korporasi dengan PPN Keluaran 11%",
      lines: [
        { accountCode: "1120", debit: 44400000, credit: 0, memo: "Pelunasan transfer masuk Bank BCA" },
        { accountCode: "4110", debit: 0, credit: 40000000, memo: "DPP penjualan barang dagang" },
        { accountCode: "2120", debit: 0, credit: 4400000, memo: "PPN Keluaran 11% wajib pungut" },
      ],
    },
    {
      entryNumber: "JRN-202612-0004",
      entryDate: "2026-12-16",
      description: "Pembayaran gaji staf & perlengkapan operasional gudang",
      rationale: "Beban gaji dan operasional distribusi Desember 2026",
      lines: [
        { accountCode: "5210", debit: 9500000, credit: 0, memo: "Gaji staf administrasi & gudang" },
        { accountCode: "5240", debit: 1800000, credit: 0, memo: "Perlengkapan kemasan & operasional" },
        { accountCode: "1120", debit: 0, credit: 11300000, memo: "Pembayaran via Bank BCA Operasional" },
      ],
    },
  ],
};

async function seedDemoLedgerEntries(
  client: PoolClient,
  entityId: string,
  taxStatus: TaxStatus,
): Promise<void> {
  const periodRes = await client.query<{ id: string }>(
    `SELECT id FROM accounting_periods
     WHERE entity_id = $1 AND start_date = $2 AND end_date = $3
     LIMIT 1`,
    [entityId, DEFAULT_PERIOD.startDate, DEFAULT_PERIOD.endDate],
  );
  const periodId = periodRes.rows[0]?.id;
  if (!periodId) return;

  const accountsRes = await client.query<{ id: string; code: string }>(
    "SELECT id, code FROM chart_of_accounts WHERE entity_id = $1",
    [entityId],
  );
  const accountIdByCode = new Map(accountsRes.rows.map((r) => [r.code, r.id]));

  const specs = DEMO_LEDGER_SEEDS[taxStatus];
  for (const spec of specs) {
    const existing = await client.query<{ id: string }>(
      "SELECT id FROM journal_entries WHERE entity_id = $1 AND entry_number = $2",
      [entityId, spec.entryNumber],
    );
    if (existing.rows.length > 0) continue;

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO journal_entries (
         entity_id, period_id, entry_number, entry_date, description,
         status, source_type, rationale, created_by
       )
       VALUES ($1, $2, $3, $4, $5, 'DRAFT', 'SEED', $6, 'Sistem Demo')
       RETURNING id`,
      [
        entityId,
        periodId,
        spec.entryNumber,
        spec.entryDate,
        spec.description,
        spec.rationale,
      ],
    );
    const entryId = inserted.rows[0].id;

    for (let idx = 0; idx < spec.lines.length; idx++) {
      const line = spec.lines[idx];
      const accountId = accountIdByCode.get(line.accountCode);
      if (!accountId) {
        throw new Error(`Akun seed ${line.accountCode} tidak ditemukan`);
      }
      await client.query(
        `INSERT INTO journal_lines (journal_entry_id, entity_id, account_id, line_no, debit, credit, memo)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [entryId, entityId, accountId, idx + 1, line.debit, line.credit, line.memo],
      );
    }

    await client.query(
      `UPDATE journal_entries
       SET status = 'POSTED', posted_by = 'Sistem Demo', posted_at = $2::timestamptz
       WHERE id = $1`,
      [entryId, `${spec.entryDate}T09:00:00Z`],
    );

    const totalDebit = spec.lines.reduce((sum, l) => sum + l.debit, 0);
    await client.query(
      `INSERT INTO audit_logs (entity_id, actor, action, target_type, target_id, rationale, before_state, after_state)
       VALUES ($1, 'Sistem Demo', 'SEED_POSTED_JOURNAL', 'JOURNAL_ENTRY', $2, $3, NULL, $4::jsonb)`,
      [
        entityId,
        entryId,
        spec.rationale,
        JSON.stringify({
          entryNumber: spec.entryNumber,
          entryDate: spec.entryDate,
          description: spec.description,
          status: "POSTED",
          totalDebit,
          totalCredit: totalDebit,
        }),
      ],
    );
  }
}

async function insertDemoEntities(
  client: PoolClient,
  ownerScope: string,
): Promise<void> {
  const useFixedIds = ownerScope === DEFAULT_DEMO_OWNER_SCOPE;
  for (const seed of DEMO_ENTITIES) {
    const entityId = useFixedIds ? seed.id : randomUUID();
    await client.query(
      `INSERT INTO entities (id, name, tax_status, taxpayer_type, business_type, npwp, is_demo_seed, owner_scope, last_active_at)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, now())
       ON CONFLICT (id) DO NOTHING`,
      [
        entityId,
        seed.name,
        seed.taxStatus,
        seed.taxpayerType,
        seed.businessType,
        seed.npwp,
        ownerScope,
      ],
    );
    await seedEntityDefaults(client, entityId, seed.taxStatus);
    await seedDemoLedgerEntries(client, entityId, seed.taxStatus);
  }
}

export async function purgeExpiredSandboxes(
  ttlHours = SANDBOX_TTL_HOURS,
): Promise<number> {
  await ensureMigrated();
  const safeHours = Math.max(1, Math.floor(ttlHours));
  return withTransaction(async (client) => {
    await client.query("SET LOCAL app.allow_demo_reset = 'true'");
    const res = await client.query<{ id: string }>(
      `DELETE FROM entities
       WHERE owner_scope LIKE 'demo:%'
         AND last_active_at < now() - make_interval(hours => $1)
       RETURNING id`,
      [safeHours],
    );
    return res.rowCount ?? res.rows.length;
  });
}

export async function maybePurgeExpiredSandboxes(): Promise<void> {
  const now = Date.now();
  if (now - lastCleanupAtMs < CLEANUP_INTERVAL_MS) return;
  lastCleanupAtMs = now;
  try {
    await purgeExpiredSandboxes(SANDBOX_TTL_HOURS);
  } catch (err) {
    console.error("Opportunistic sandbox cleanup failed:", err);
  }
}

export async function touchOwnerScopeActivity(
  ownerScope: string,
): Promise<void> {
  if (!ownerScope.startsWith("demo:")) return;
  await query(
    `UPDATE entities
     SET last_active_at = now()
     WHERE owner_scope = $1
       AND last_active_at < now() - interval '5 minutes'`,
    [ownerScope],
  );
}

export async function ensureSandboxSeeded(ownerScope: string): Promise<void> {
  await ensureMigrated();
  await maybePurgeExpiredSandboxes();
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      ownerScope,
    ]);
    const countRes = await client.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM entities WHERE owner_scope = $1",
      [ownerScope],
    );
    if (Number(countRes.rows[0]?.count ?? "0") === 0) {
      await insertDemoEntities(client, ownerScope);
    }
  });
}

export async function resetSandboxData(ownerScope: string): Promise<void> {
  if (!ownerScope.startsWith("demo:")) {
    throw new Error("Reset data demo hanya diizinkan pada Sesi Sandbox");
  }
  await ensureMigrated();
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      ownerScope,
    ]);
    await client.query("SET LOCAL app.allow_demo_reset = 'true'");
    await client.query("DELETE FROM entities WHERE owner_scope = $1", [
      ownerScope,
    ]);
    await insertDemoEntities(client, ownerScope);
  });
}

export async function ensureDemoSeeded(): Promise<void> {
  await ensureSandboxSeeded(DEFAULT_DEMO_OWNER_SCOPE);
}

export async function resetDemoData(
  ownerScope = DEFAULT_DEMO_OWNER_SCOPE,
): Promise<void> {
  await resetSandboxData(ownerScope);
}
