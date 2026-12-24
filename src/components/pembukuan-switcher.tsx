"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check } from "lucide-react";
import { useEntityWorkspace } from "./entity-context";

export function PembukuanSwitcher() {
  const pathname = usePathname();
  const { context } = useEntityWorkspace();
  const openAnomalyCount = context?.openAnomalyCount ?? 0;

  const isJurnalActive = pathname.startsWith("/jurnal-buku-besar");
  const isReconActive = pathname.startsWith("/rekonsiliasi-anomali");

  return (
    <nav
      data-testid="mobile-pembukuan-switcher"
      aria-label="Pilih bagian pembukuan"
      className="grid min-h-[48px] grid-cols-2 overflow-hidden rounded-full border border-[#747775] bg-[#FFFFFF] lg:hidden"
    >
      <Link
        href="/jurnal-buku-besar"
        aria-current={isJurnalActive ? "page" : undefined}
        className={`flex min-h-[48px] items-center justify-center gap-1.5 border-r border-[#747775] px-3 text-[12px] font-medium leading-4 transition-colors duration-150 ease-out ${
          isJurnalActive
            ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
            : "bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
        }`}
      >
        {isJurnalActive && (
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>Jurnal &amp; Akun</span>
      </Link>

      <Link
        href="/rekonsiliasi-anomali"
        aria-current={isReconActive ? "page" : undefined}
        className={`flex min-h-[48px] items-center justify-center gap-1.5 px-3 text-[12px] font-medium leading-4 transition-colors duration-150 ease-out ${
          isReconActive
            ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
            : "bg-[#FFFFFF] text-[#444746] hover:bg-[#F1F3F4]"
        }`}
      >
        {isReconActive && (
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span className="tabular-nums">Rekonsiliasi ({openAnomalyCount})</span>
      </Link>
    </nav>
  );
}
