import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { searchTaxRegulation } from "@/lib/tax-regulations";
import type { TaxRegulationCategory } from "@/types/domain";

const ALLOWED_CATEGORIES = new Set<TaxRegulationCategory>([
  "PP_55_2022",
  "UU_HPP",
  "PMK_PPN",
  "SAK_EMKM",
]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const rawCat = searchParams.get("category");
    const category =
      rawCat && ALLOWED_CATEGORIES.has(rawCat as TaxRegulationCategory)
        ? (rawCat as TaxRegulationCategory)
        : undefined;

    const regulations = searchTaxRegulation(q, category);
    return NextResponse.json({ regulations });
  } catch (err) {
    return handleApiError(err, "Gagal mencari referensi regulasi pajak");
  }
}
