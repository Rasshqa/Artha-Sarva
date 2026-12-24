import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { requireEntityAccess } from "@/lib/auth/session";
import {
  generateFinancialStatementsPdf,
  generateTaxSummaryPdf,
} from "@/lib/export";
import { LedgerError } from "@/services/ledger";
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
    const type = searchParams.get("type") ?? "financial-statements";
    const periodId = searchParams.get("periodId") || undefined;

    if (type === "financial-statements") {
      const statements = await generateFinancialStatements(id, periodId);
      const pdfBytes = await generateFinancialStatementsPdf(statements);
      const filename = `laporan-keuangan-${slugify(statements.entity.name)}-${slugify(statements.period.label)}.pdf`;

      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (type === "tax-summary") {
      const { entity, period } = await resolveEntityAndPeriod(id, periodId);
      const taxSummary = await calculatePreliminaryTax(id, period.id);
      const pdfBytes = await generateTaxSummaryPdf(taxSummary, entity, period);
      const filename = `ringkasan-pajak-${slugify(entity.name)}-${slugify(period.label)}.pdf`;

      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    throw new LedgerError(
      `Tipe ekspor PDF tidak dikenal: ${type}. Gunakan financial-statements atau tax-summary.`,
      400,
    );
  } catch (err) {
    return handleApiError(err, "Gagal mengekspor PDF");
  }
}
