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

function toIsoDate(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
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
