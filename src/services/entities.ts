import { z } from "zod";
import { ensureMigrated } from "@/db/migrate";
import { query, withTransaction } from "@/db/pool";
import {
  DEFAULT_DEMO_OWNER_SCOPE,
  ensureSandboxSeeded,
  resetSandboxData,
  seedEntityDefaults,
  touchOwnerScopeActivity,
} from "@/db/seed";
import { writeAuditLog } from "@/services/audit";
import { LedgerError } from "@/services/ledger";
import type {
  AccountCategory,
  AccountingPeriod,
  AccountingPeriodStatus,
  ChartOfAccount,
  Entity,
  EntityContext,
  NormalBalance,
  TaxStatus,
  TaxpayerType,
} from "@/types/domain";

export const createEntitySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama Entitas minimal 2 karakter")
    .max(120, "Nama Entitas maksimal 120 karakter"),
  taxStatus: z.enum(["NON_PKP", "PKP"]),
  taxpayerType: z.enum(["ORANG_PRIBADI", "BADAN"]).optional(),
  businessType: z.string().trim().max(120).optional().default(""),
  npwp: z.string().trim().max(40).nullable().optional(),
  seedSampleData: z.boolean().optional().default(false),
});

export type CreateEntityInput = z.input<typeof createEntitySchema>;

interface EntityRow {
  id: string;
  name: string;
  tax_status: TaxStatus;
  taxpayer_type: TaxpayerType;
  business_type: string;
  npwp: string | null;
  is_demo_seed: boolean;
  owner_scope: string;
  last_active_at: Date | string;
  created_at: Date | string;
}

interface AccountRow {
  id: string;
  entity_id: string;
  code: string;
  name: string;
  category: AccountCategory;
  normal_balance: NormalBalance;
  is_cash_or_bank: boolean;
  is_active: boolean;
}

interface PeriodRow {
  id: string;
  entity_id: string;
  label: string;
  start_date: Date | string;
  end_date: Date | string;
  status: AccountingPeriodStatus;
  closed_at: Date | string | null;
}

function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

const isoCalendarDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
  .refine(isValidCalendarDate, "Tanggal kalender tidak valid");

export const createAccountSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Kode akun harus terdiri dari tepat 4 digit angka"),
  name: z
    .string()
    .trim()
    .min(2, "Nama akun minimal 2 karakter")
    .max(120, "Nama akun maksimal 120 karakter"),
  category: z.enum(["ASET", "LIABILITAS", "EKUITAS", "PENDAPATAN", "BEBAN"]),
  normalBalance: z.enum(["DEBIT", "CREDIT"]),
  isCashOrBank: z.boolean().optional().default(false),
});

export type CreateAccountInput = z.input<typeof createAccountSchema>;

export const createPeriodSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(3, "Label Periode Akuntansi minimal 3 karakter")
      .max(80, "Label Periode Akuntansi maksimal 80 karakter"),
    startDate: isoCalendarDateSchema,
    endDate: isoCalendarDateSchema,
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "Tanggal akhir tidak boleh lebih awal dari tanggal mulai",
    path: ["endDate"],
  });

export type CreatePeriodInput = z.input<typeof createPeriodSchema>;

function toIsoDate(value: Date | string): string {
  if (value instanceof Date) {
    // node-postgres parses SQL DATE columns as local-midnight Date instances;
    // reading local calendar parts prevents UTC-offset day shifting (e.g. WIB).
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

function mapEntity(row: EntityRow): Entity {
  return {
    id: row.id,
    name: row.name,
    taxStatus: row.tax_status,
    taxpayerType: row.taxpayer_type,
    businessType: row.business_type,
    npwp: row.npwp,
    isDemoSeed: row.is_demo_seed,
    ownerScope: row.owner_scope,
    lastActiveAt:
      row.last_active_at instanceof Date
        ? row.last_active_at.toISOString()
        : String(row.last_active_at),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

function mapAccount(row: AccountRow): ChartOfAccount {
  return {
    id: row.id,
    entityId: row.entity_id,
    code: row.code,
    name: row.name,
    category: row.category,
    normalBalance: row.normal_balance,
    isCashOrBank: row.is_cash_or_bank,
    isActive: row.is_active,
  };
}

function mapPeriod(row: PeriodRow): AccountingPeriod {
  return {
    id: row.id,
    entityId: row.entity_id,
    label: row.label,
    startDate: toIsoDate(row.start_date),
    endDate: toIsoDate(row.end_date),
    status: row.status,
    closedAt: row.closed_at
      ? row.closed_at instanceof Date
        ? row.closed_at.toISOString()
        : String(row.closed_at)
      : null,
  };
}

export async function listEntities(
  ownerScope: string = DEFAULT_DEMO_OWNER_SCOPE,
): Promise<Entity[]> {
  if (ownerScope.startsWith("demo:")) {
    await ensureSandboxSeeded(ownerScope);
    await touchOwnerScopeActivity(ownerScope);
  } else {
    await ensureMigrated();
  }
  const res = await query<EntityRow>(
    `SELECT id, name, tax_status, taxpayer_type, business_type, npwp, is_demo_seed, owner_scope, last_active_at, created_at
     FROM entities
     WHERE owner_scope = $1
     ORDER BY is_demo_seed DESC, tax_status ASC, created_at ASC, id ASC`,
    [ownerScope],
  );
  return res.rows.map(mapEntity);
}

export async function getEntityContext(
  entityId: string,
  ownerScope?: string,
): Promise<EntityContext | null> {
  if (ownerScope?.startsWith("demo:")) {
    await ensureSandboxSeeded(ownerScope);
    await touchOwnerScopeActivity(ownerScope);
  } else {
    await ensureMigrated();
  }

  const entityRes = ownerScope
    ? await query<EntityRow>(
        `SELECT id, name, tax_status, taxpayer_type, business_type, npwp, is_demo_seed, owner_scope, last_active_at, created_at
         FROM entities
         WHERE id = $1 AND owner_scope = $2`,
        [entityId, ownerScope],
      )
    : await query<EntityRow>(
        `SELECT id, name, tax_status, taxpayer_type, business_type, npwp, is_demo_seed, owner_scope, last_active_at, created_at
         FROM entities
         WHERE id = $1`,
        [entityId],
      );
  const entityRow = entityRes.rows[0];
  if (!entityRow) return null;

  const [accountsRes, periodsRes, pendingRes, anomalyRes, cashRes] =
    await Promise.all([
      query<AccountRow>(
        `SELECT id, entity_id, code, name, category, normal_balance, is_cash_or_bank, is_active
         FROM chart_of_accounts
         WHERE entity_id = $1
         ORDER BY code ASC`,
        [entityId],
      ),
      query<PeriodRow>(
        `SELECT id, entity_id, label, start_date, end_date, status, closed_at
         FROM accounting_periods
         WHERE entity_id = $1
         ORDER BY start_date DESC`,
        [entityId],
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM approval_requests
         WHERE entity_id = $1 AND status = 'PENDING'`,
        [entityId],
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM anomalies
         WHERE entity_id = $1 AND status IN ('OPEN', 'CORRECTION_PROPOSED')`,
        [entityId],
      ),
      query<{ balance: string }>(
        `SELECT COALESCE(SUM(jl.debit - jl.credit), 0)::text AS balance
         FROM journal_lines jl
         INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
         INNER JOIN chart_of_accounts coa ON coa.id = jl.account_id
         WHERE jl.entity_id = $1
           AND je.status = 'POSTED'
           AND coa.is_cash_or_bank = TRUE`,
        [entityId],
      ),
    ]);

  return {
    entity: mapEntity(entityRow),
    accounts: accountsRes.rows.map(mapAccount),
    periods: periodsRes.rows.map(mapPeriod),
    pendingApprovalCount: Number(pendingRes.rows[0]?.count ?? "0"),
    openAnomalyCount: Number(anomalyRes.rows[0]?.count ?? "0"),
    cashBalance: Number(cashRes.rows[0]?.balance ?? "0"),
  };
}

export async function createEntity(
  input: CreateEntityInput,
  options?: { ownerScope?: string; actorLabel?: string; seedSampleData?: boolean },
): Promise<EntityContext> {
  const ownerScope = options?.ownerScope ?? DEFAULT_DEMO_OWNER_SCOPE;
  if (ownerScope.startsWith("demo:")) {
    await ensureSandboxSeeded(ownerScope);
  } else {
    await ensureMigrated();
  }
  const parsed = createEntitySchema.parse(input);
  const taxpayerType: TaxpayerType =
    parsed.taxpayerType ?? (parsed.taxStatus === "PKP" ? "BADAN" : "ORANG_PRIBADI");

  const entityId = await withTransaction(async (client) => {
    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO entities (name, tax_status, taxpayer_type, business_type, npwp, is_demo_seed, owner_scope, last_active_at)
       VALUES ($1, $2, $3, $4, $5, FALSE, $6, now())
       RETURNING id`,
      [
        parsed.name,
        parsed.taxStatus,
        taxpayerType,
        parsed.businessType,
        parsed.npwp && parsed.npwp.length > 0 ? parsed.npwp : null,
        ownerScope,
      ],
    );
    const newId = insertRes.rows[0].id;
    await seedEntityDefaults(client, newId, parsed.taxStatus);
    return newId;
  });

  if (options?.seedSampleData ?? parsed.seedSampleData) {
    const { loadSyntheticSampleKit } = await import("./documents");
    await loadSyntheticSampleKit(entityId);
  }

  const context = await getEntityContext(entityId, ownerScope);
  if (!context) {
    throw new Error("Gagal memuat konteks Entitas yang baru dibuat");
  }
  return context;
}

export async function listChartOfAccounts(
  entityId: string,
): Promise<ChartOfAccount[]> {
  await ensureMigrated();
  const res = await query<AccountRow>(
    `SELECT id, entity_id, code, name, category, normal_balance, is_cash_or_bank, is_active
     FROM chart_of_accounts
     WHERE entity_id = $1
     ORDER BY code ASC`,
    [entityId],
  );
  return res.rows.map(mapAccount);
}

export async function createChartOfAccount(
  entityId: string,
  input: CreateAccountInput,
  actorLabel = "Akuntan",
): Promise<ChartOfAccount> {
  await ensureMigrated();
  const parsed = createAccountSchema.parse(input);

  try {
    return await withTransaction(async (client) => {
      const entityLock = await client.query<{ id: string }>(
        "SELECT id FROM entities WHERE id = $1 FOR UPDATE",
        [entityId],
      );
      if (entityLock.rows.length === 0) {
        throw new LedgerError("Entitas tidak ditemukan", 404);
      }

      const existingRes = await client.query<{ id: string; name: string }>(
        `SELECT id, name
         FROM chart_of_accounts
         WHERE entity_id = $1 AND code = $2
         LIMIT 1`,
        [entityId, parsed.code],
      );
      if (existingRes.rows[0]) {
        throw new LedgerError(
          `Kode akun ${parsed.code} sudah digunakan (${existingRes.rows[0].name}) pada Daftar Akun Entitas ini`,
          409,
        );
      }

      const insertRes = await client.query<AccountRow>(
        `INSERT INTO chart_of_accounts (entity_id, code, name, category, normal_balance, is_cash_or_bank, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)
         RETURNING id, entity_id, code, name, category, normal_balance, is_cash_or_bank, is_active`,
        [
          entityId,
          parsed.code,
          parsed.name,
          parsed.category,
          parsed.normalBalance,
          parsed.isCashOrBank,
        ],
      );
      const account = mapAccount(insertRes.rows[0]);

      await writeAuditLog(client, {
        entityId,
        actor: actorLabel,
        action: "CREATE_ACCOUNT",
        targetType: "CHART_OF_ACCOUNT",
        targetId: account.id,
        rationale: `Menambahkan akun kustom ${account.code} — ${account.name} (${account.category}, ${account.normalBalance})`,
        beforeState: null,
        afterState: {
          code: account.code,
          name: account.name,
          category: account.category,
          normalBalance: account.normalBalance,
          isCashOrBank: account.isCashOrBank,
          isActive: account.isActive,
        },
      });

      return account;
    });
  } catch (error) {
    const pgCode =
      typeof error === "object" && error !== null && "code" in error
        ? (error as { code?: unknown }).code
        : undefined;
    if (pgCode === "23505") {
      throw new LedgerError(
        `Kode akun ${parsed.code} sudah digunakan pada Daftar Akun Entitas ini`,
        409,
      );
    }
    throw error;
  }
}

export async function listAccountingPeriods(
  entityId: string,
): Promise<AccountingPeriod[]> {
  await ensureMigrated();
  const res = await query<PeriodRow>(
    `SELECT id, entity_id, label, start_date, end_date, status, closed_at
     FROM accounting_periods
     WHERE entity_id = $1
     ORDER BY start_date DESC`,
    [entityId],
  );
  return res.rows.map(mapPeriod);
}

export async function createAccountingPeriod(
  entityId: string,
  input: CreatePeriodInput,
  actorLabel = "Akuntan",
): Promise<AccountingPeriod> {
  await ensureMigrated();
  const parsed = createPeriodSchema.parse(input);

  return withTransaction(async (client) => {
    const entityLock = await client.query<{ id: string }>(
      "SELECT id FROM entities WHERE id = $1 FOR UPDATE",
      [entityId],
    );
    if (entityLock.rows.length === 0) {
      throw new LedgerError("Entitas tidak ditemukan", 404);
    }

    const overlapRes = await client.query<{
      id: string;
      label: string;
      start_date: Date | string;
      end_date: Date | string;
    }>(
      `SELECT id, label, start_date, end_date
       FROM accounting_periods
       WHERE entity_id = $1
         AND start_date <= $3::date
         AND end_date >= $2::date
       LIMIT 1`,
      [entityId, parsed.startDate, parsed.endDate],
    );
    if (overlapRes.rows[0]) {
      const hit = overlapRes.rows[0];
      throw new LedgerError(
        `Rentang tanggal bertumpuk dengan Periode Akuntansi "${hit.label}" (${toIsoDate(hit.start_date)} s.d. ${toIsoDate(hit.end_date)})`,
        409,
      );
    }

    const insertRes = await client.query<PeriodRow>(
      `INSERT INTO accounting_periods (entity_id, label, start_date, end_date, status)
       VALUES ($1, $2, $3::date, $4::date, 'TERBUKA')
       RETURNING id, entity_id, label, start_date, end_date, status, closed_at`,
      [entityId, parsed.label, parsed.startDate, parsed.endDate],
    );
    const period = mapPeriod(insertRes.rows[0]);

    await writeAuditLog(client, {
      entityId,
      actor: actorLabel,
      action: "CREATE_ACCOUNTING_PERIOD",
      targetType: "ACCOUNTING_PERIOD",
      targetId: period.id,
      rationale: `Membuka Periode Akuntansi baru "${period.label}" (${period.startDate} s.d. ${period.endDate})`,
      beforeState: null,
      afterState: {
        label: period.label,
        startDate: period.startDate,
        endDate: period.endDate,
        status: period.status,
      },
    });

    return period;
  });
}

export async function resetDemoWorkspace(
  ownerScope: string = DEFAULT_DEMO_OWNER_SCOPE,
): Promise<{
  entities: Entity[];
  activeEntityId: string;
}> {
  await resetSandboxData(ownerScope);
  const entities = await listEntities(ownerScope);
  return {
    entities,
    activeEntityId: entities[0]?.id ?? "",
  };
}
