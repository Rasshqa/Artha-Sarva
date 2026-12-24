import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import {
  generateBalanceSheetCsv,
  generateIncomeStatementCsv,
  generateLedgerCsv,
  generateTaxSummaryCsv,
} from "@/lib/export";
import { LedgerError, listJournalEntries } from "@/services/ledger";
import {
  generateFinancialStatements,
  resolveEntityAndPeriod,
} from "@/services/reports";
import { calculatePreliminaryTax } from "@/services/tax";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await requireEntityAccess(request, id);
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") ?? "buku-besar";
    const periodId = searchParams.get("periodId") || undefined;

    const { entity, period } = await resolveEntityAndPeriod(id, periodId);
    const suffix = `${slugify(entity.name)}-${slugify(period.label)}`;

    let csv = "";
    let filename = "";

    if (type === "buku-besar") {
      const postedEntries = await listJournalEntries(id, "POSTED");
      const filtered = postedEntries.filter((e) => e.periodId === period.id);
      csv = generateLedgerCsv(filtered);
      filename = `buku-besar-${suffix}.csv`;
    } else if (type === "laba-rugi") {
      const statements = await generateFinancialStatements(id, period.id);
      csv = generateIncomeStatementCsv(statements);
      filename = `laporan-laba-rugi-${suffix}.csv`;
    } else if (type === "neraca") {
      const statements = await generateFinancialStatements(id, period.id);
      csv = generateBalanceSheetCsv(statements);
      filename = `laporan-neraca-${suffix}.csv`;
    } else if (type === "ringkasan-pajak") {
      const taxSummary = await calculatePreliminaryTax(id, period.id);
      csv = generateTaxSummaryCsv(taxSummary, entity, period);
      filename = `ringkasan-pajak-${suffix}.csv`;
    } else {
      throw new LedgerError(
        `Tipe ekspor CSV tidak dikenal: ${type}. Gunakan buku-besar, laba-rugi, neraca, atau ringkasan-pajak.`,
        400,
      );
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, "Gagal mengekspor CSV");
  }
}
