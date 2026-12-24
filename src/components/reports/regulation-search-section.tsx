"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import type {
  TaxRegulationCategory,
  TaxRegulationCitation,
} from "@/types/domain";

const CATEGORY_CHIPS: { value: TaxRegulationCategory; label: string }[] = [
  { value: "PP_55_2022", label: "PP 55/2022" },
  { value: "UU_HPP", label: "UU HPP" },
  { value: "PMK_PPN", label: "PMK PPN" },
  { value: "SAK_EMKM", label: "SAK EMKM" },
];

export function RegulationSearchSection() {
  const [regQuery, setRegQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<TaxRegulationCategory | null>(null);
  const [regResults, setRegResults] = useState<TaxRegulationCitation[]>([]);
  const [searchingReg, setSearchingReg] = useState(false);

  const fetchRegulations = useCallback(
    async (
      query: string,
      category: TaxRegulationCategory | null,
      signal?: AbortSignal,
    ) => {
      setSearchingReg(true);
      try {
        const params = new URLSearchParams();
        params.set("q", query);
        if (category) {
          params.set("category", category);
        }
        const res = await fetch(`/api/tax-regulations?${params.toString()}`, {
          cache: "no-store",
          signal,
        });
        if (res.ok) {
          const data = await res.json();
          setRegResults((data.regulations as TaxRegulationCitation[]) ?? []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        setSearchingReg(false);
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchRegulations(regQuery, selectedCategory, controller.signal);
    return () => controller.abort();
  }, [regQuery, selectedCategory, fetchRegulations]);

  function handleCategoryToggle(category: TaxRegulationCategory) {
    setSelectedCategory((prev) => (prev === category ? null : category));
  }

  return (
    <section
      id="referensi-regulasi"
      data-testid="regulation-search-section"
      aria-labelledby="referensi-regulasi-title"
      className="flex flex-col gap-4 rounded-xl border border-[#DADCE0] bg-[#FFFFFF] p-5 lg:p-6"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h2
            id="referensi-regulasi-title"
            className="text-[16px] font-semibold leading-6 text-[#1F1F1F]"
          >
            Referensi Regulasi Pajak
          </h2>
          <p className="text-[13px] leading-[18px] text-[#444746]">
            Cari rujukan pasal PP 55/2022, UU HPP, PMK PPN, dan SAK EMKM secara
            langsung.
          </p>
        </div>

        <div className="relative w-full md:w-88">
          <label htmlFor="regulation-search-input" className="sr-only">
            Cari regulasi pajak dan SAK EMKM
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5F6368]"
            aria-hidden="true"
          />
          <input
            id="regulation-search-input"
            data-testid="regulation-search-input"
            type="search"
            value={regQuery}
            onChange={(e) => setRegQuery(e.target.value)}
            placeholder="Cari: 500 juta, PPN 11%, SAK EMKM..."
            className="min-h-[48px] w-full rounded-full border border-[#747775] bg-[#FFFFFF] pr-4 pl-10 text-[13px] text-[#1F1F1F] placeholder:text-[#5F6368] focus:border-[#0B57D0] focus:outline-none focus:ring-2 focus:ring-[#0B57D0]/25 lg:min-h-[40px]"
          />
        </div>
      </div>

      {/* Category Filter Chips */}
      <fieldset className="m-0 flex flex-wrap items-center gap-2 border-0 p-0">
        <legend className="sr-only">Filter kategori regulasi</legend>
        {CATEGORY_CHIPS.map((chip) => {
          const isActive = selectedCategory === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              data-testid="regulation-category-chip"
              aria-pressed={isActive}
              onClick={() => handleCategoryToggle(chip.value)}
              className={`inline-flex min-h-[40px] items-center rounded-full px-4 py-1.5 text-[12px] font-medium transition-colors duration-150 ease-out ${
                isActive
                  ? "bg-[#D3E3FD] font-semibold text-[#041E49]"
                  : "border border-[#DADCE0] bg-[#F1F3F4] text-[#444746] hover:bg-[#E8EAED]"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </fieldset>

      {/* Regulation Results */}
      {searchingReg ? (
        <p className="py-2 text-[13px] text-[#5F6368]">Mencari regulasi...</p>
      ) : regResults.length === 0 ? (
        <p className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-4 py-3 text-[13px] text-[#444746]">
          Tidak ada regulasi yang cocok dengan kata kunci &ldquo;{regQuery}
          &rdquo;
          {selectedCategory ? ` pada kategori terpilih` : ""}.
        </p>
      ) : (
        <div className="divide-y divide-[#DADCE0] overflow-hidden rounded-xl border border-[#DADCE0]">
          {regResults.map((reg) => {
            const categoryLabel =
              CATEGORY_CHIPS.find((c) => c.value === reg.category)?.label ??
              reg.category;
            return (
              <a
                key={reg.id}
                href={reg.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start justify-between gap-3 bg-[#FFFFFF] px-4 py-3.5 transition-colors duration-150 ease-out hover:bg-[#F8F9FA] lg:px-5"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B57D0]">
                      {categoryLabel}
                    </span>
                    <span className="text-[14px] font-semibold leading-5 text-[#1F1F1F] group-hover:text-[#0B57D0]">
                      {reg.code} &bull; {reg.title}
                    </span>
                  </div>
                  <p className="text-[13px] leading-[18px] text-[#444746]">
                    {reg.summary}
                  </p>
                  <p className="font-metric text-[11px] text-[#5F6368]">
                    {reg.articleRef}
                  </p>
                </div>
                <ExternalLink
                  className="mt-1 h-4 w-4 shrink-0 text-[#5F6368] group-hover:text-[#0B57D0]"
                  aria-hidden="true"
                />
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}
