import { query } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import { getEntityContext } from "@/services/entities";
import { LedgerError } from "@/services/ledger";
import type {
  AccountCategory,
  AccountingPeriod,
  BalanceSheet,
  FinancialStatementLine,
  FinancialStatements,
  IncomeStatement,
  NormalBalance,
} from "@/types/domain";

interface AccountAggregateRow {
  account_id: string;
  account_code: string;
  account_name: string;
  category: AccountCategory;
  normal_balance: NormalBalance;
  debit_total: string | number;
  credit_total: string | number;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function mapAggregateLine(
  row: AccountAggregateRow,
  balance: number,
): FinancialStatementLine {
  return {
    accountId: row.account_id,
    accountCode: row.account_code,
    accountName: row.account_name,
    category: row.category,
    normalBalance: row.normal_balance,
    debitTotal: roundMoney(Number(row.debit_total)),
    creditTotal: roundMoney(Number(row.credit_total)),
    balance: roundMoney(balance),
  };
}

export async function resolveEntityAndPeriod(
  entityId: string,
  periodId?: string,
): Promise<{
  entity: NonNullable<Awaited<ReturnType<typeof getEntityContext>>>["entity"];
  period: AccountingPeriod;
}> {
  await ensureDemoSeeded();
  const ctx = await getEntityContext(entityId);
  if (!ctx) {
    throw new LedgerError("Entitas tidak ditemukan", 404);
  }
  const period = periodId
    ? ctx.periods.find((p) => p.id === periodId)
    : ctx.periods[0];
  if (!period) {
    throw new LedgerError("Periode Akuntansi tidak ditemukan untuk Entitas ini", 404);
  }
  return { entity: ctx.entity, period };
}

/**
 * Computes SAK EMKM Laporan Laba Rugi and Laporan Posisi Keuangan (Neraca)
 * purely deterministically from immutable POSTED Jurnal Terposting in Buku Besar.
 */
export async function generateFinancialStatements(
  entityId: string,
  periodId?: string,
): Promise<FinancialStatements> {
  const { entity, period } = await resolveEntityAndPeriod(entityId, periodId);

  const [periodAggRes, cumulativeAggRes, countRes] = await Promise.all([
    // Period-scoped activity for Laporan Laba Rugi (POSTED only)
    query<AccountAggregateRow>(
      `SELECT coa.id AS account_id,
              coa.code AS account_code,
              coa.name AS account_name,
              coa.category,
              coa.normal_balance,
              COALESCE(SUM(jl.debit), 0) AS debit_total,
              COALESCE(SUM(jl.credit), 0) AS credit_total
       FROM journal_lines jl
       INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
       INNER JOIN chart_of_accounts coa ON coa.id = jl.account_id
       WHERE je.entity_id = $1
         AND je.status = 'POSTED'
         AND je.period_id = $2
       GROUP BY coa.id, coa.code, coa.name, coa.category, coa.normal_balance
       ORDER BY coa.code ASC`,
      [entityId, period.id],
    ),
    // Cumulative balances up to period.endDate for Neraca (POSTED only)
    query<AccountAggregateRow>(
      `SELECT coa.id AS account_id,
              coa.code AS account_code,
              coa.name AS account_name,
              coa.category,
              coa.normal_balance,
              COALESCE(SUM(jl.debit), 0) AS debit_total,
              COALESCE(SUM(jl.credit), 0) AS credit_total
       FROM journal_lines jl
       INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
       INNER JOIN chart_of_accounts coa ON coa.id = jl.account_id
       WHERE je.entity_id = $1
         AND je.status = 'POSTED'
         AND je.entry_date <= $2::date
       GROUP BY coa.id, coa.code, coa.name, coa.category, coa.normal_balance
       ORDER BY coa.code ASC`,
      [entityId, period.endDate],
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM journal_entries
       WHERE entity_id = $1
         AND status = 'POSTED'
         AND period_id = $2`,
      [entityId, period.id],
    ),
  ]);

  // 1. Laporan Laba Rugi (Period)
  const revenues: FinancialStatementLine[] = [];
  const expenses: FinancialStatementLine[] = [];

  for (const row of periodAggRes.rows) {
    const debit = Number(row.debit_total);
    const credit = Number(row.credit_total);
    if (row.category === "PENDAPATAN") {
      const balance = roundMoney(credit - debit);
      if (balance !== 0) revenues.push(mapAggregateLine(row, balance));
    } else if (row.category === "BEBAN") {
      const balance = roundMoney(debit - credit);
      if (balance !== 0) expenses.push(mapAggregateLine(row, balance));
    }
  }

  const totalRevenue = roundMoney(
    revenues.reduce((sum, line) => sum + line.balance, 0),
  );
  const totalExpenses = roundMoney(
    expenses.reduce((sum, line) => sum + line.balance, 0),
  );
  const netIncome = roundMoney(totalRevenue - totalExpenses);

  const incomeStatement: IncomeStatement = {
    revenues,
    expenses,
    totalRevenue,
    totalExpenses,
    netIncome,
  };

  // 2. Laporan Posisi Keuangan (Neraca) as of period.endDate
  const assets: FinancialStatementLine[] = [];
  const liabilities: FinancialStatementLine[] = [];
  const equity: FinancialStatementLine[] = [];
  let cumulativeRevenue = 0;
  let cumulativeExpenses = 0;

  for (const row of cumulativeAggRes.rows) {
    const debit = Number(row.debit_total);
    const credit = Number(row.credit_total);

    if (row.category === "ASET") {
      const balance = roundMoney(debit - credit);
      if (balance !== 0) assets.push(mapAggregateLine(row, balance));
    } else if (row.category === "LIABILITAS") {
      const balance = roundMoney(credit - debit);
      if (balance !== 0) liabilities.push(mapAggregateLine(row, balance));
    } else if (row.category === "EKUITAS") {
      const balance = roundMoney(credit - debit);
      if (balance !== 0) equity.push(mapAggregateLine(row, balance));
    } else if (row.category === "PENDAPATAN") {
      cumulativeRevenue = roundMoney(cumulativeRevenue + (credit - debit));
    } else if (row.category === "BEBAN") {
      cumulativeExpenses = roundMoney(cumulativeExpenses + (debit - credit));
    }
  }

  const currentPeriodEarnings = roundMoney(
    cumulativeRevenue - cumulativeExpenses,
  );
  const totalAssets = roundMoney(
    assets.reduce((sum, line) => sum + line.balance, 0),
  );
  const totalLiabilities = roundMoney(
    liabilities.reduce((sum, line) => sum + line.balance, 0),
  );
  const baseEquity = roundMoney(
    equity.reduce((sum, line) => sum + line.balance, 0),
  );
  const totalEquity = roundMoney(baseEquity + currentPeriodEarnings);
  const totalLiabilitiesAndEquity = roundMoney(totalLiabilities + totalEquity);
  const difference = roundMoney(totalAssets - totalLiabilitiesAndEquity);

  const balanceSheet: BalanceSheet = {
    assets,
    liabilities,
    equity,
    currentPeriodEarnings,
    totalAssets,
    totalLiabilities,
    totalEquity,
    totalLiabilitiesAndEquity,
    difference,
    isBalanced: difference === 0,
  };

  return {
    entity,
    period,
    generatedAt: new Date().toISOString(),
    postedJournalCount: Number(countRes.rows[0]?.count ?? "0"),
    incomeStatement,
    balanceSheet,
  };
}
