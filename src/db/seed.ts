import type { PoolClient } from "pg";
import type {
  AccountCategory,
  NormalBalance,
  TaxStatus,
  TaxpayerType,
} from "@/types/domain";
import { ensureMigrated } from "./migrate";
import { withTransaction } from "./pool";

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

async function insertDemoEntities(client: PoolClient): Promise<void> {
  for (const seed of DEMO_ENTITIES) {
    await client.query(
      `INSERT INTO entities (id, name, tax_status, taxpayer_type, business_type, npwp, is_demo_seed)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [
        seed.id,
        seed.name,
        seed.taxStatus,
        seed.taxpayerType,
        seed.businessType,
        seed.npwp,
      ],
    );
    await seedEntityDefaults(client, seed.id, seed.taxStatus);
  }
}

export async function ensureDemoSeeded(): Promise<void> {
  await ensureMigrated();
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(724902)");
    const countRes = await client.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM entities",
    );
    if (Number(countRes.rows[0]?.count ?? "0") === 0) {
      await insertDemoEntities(client);
    }
  });
}

export async function resetDemoData(): Promise<void> {
  await ensureMigrated();
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(724902)");
    await client.query("DELETE FROM entities");
    await insertDemoEntities(client);
  });
}
