import type {
  TaxRegulationCategory,
  TaxRegulationCitation,
} from "@/types/domain";

interface RegulationRecord extends TaxRegulationCitation {
  keywords: string[];
}

const REGULATIONS_KB: RegulationRecord[] = [
  {
    id: "PP-55-2022-PASAL-56",
    code: "PP 55/2022 Pasal 56–57",
    title: "Tarif PPh Final UMKM 0,5% dari Peredaran Bruto",
    category: "PP_55_2022",
    articleRef: "Pasal 56 ayat (1) & Pasal 57 PP No. 55 Tahun 2022",
    summary:
      "Atas penghasilan dari usaha yang diterima atau diperoleh Wajib Pajak dalam negeri yang memiliki peredaran bruto tidak melebihi Rp4.800.000.000 dalam 1 Tahun Pajak dikenai Pajak Penghasilan yang bersifat final dengan tarif 0,5%.",
    url: "https://peraturan.bpk.go.id/Details/234926/pp-no-55-tahun-2022",
    keywords: [
      "pph final",
      "umkm",
      "0.5%",
      "0,5%",
      "omzet",
      "peredaran bruto",
      "4.8 miliar",
      "non-pkp",
      "pp 55",
    ],
  },
  {
    id: "PP-55-2022-PASAL-60",
    code: "PP 55/2022 Pasal 60 & UU HPP Pasal 7 ayat (2a)",
    title: "Batas Peredaran Bruto Tidak Kena Pajak Rp500 Juta/Tahun (WP Orang Pribadi)",
    category: "PP_55_2022",
    articleRef: "Pasal 60 ayat (2) PP No. 55 Tahun 2022 jo. Pasal 7 ayat (2a) UU No. 7 Tahun 2021 (UU HPP)",
    summary:
      "Wajib Pajak Orang Pribadi yang menghitung PPh Final 0,5% atas bagian peredaran bruto sampai dengan Rp500.000.000 dalam 1 Tahun Pajak tidak dikenai Pajak Penghasilan. Fasilitas bebas pajak Rp500 juta ini tidak berlaku bagi Wajib Pajak Badan (CV, PT, Koperasi, Firma).",
    url: "https://peraturan.bpk.go.id/Details/234926/pp-no-55-tahun-2022",
    keywords: [
      "500 juta",
      "rp500 juta",
      "threshold",
      "batas",
      "orang pribadi",
      "badan",
      "tidak kena pajak",
      "uu hpp",
      "pp 55",
      "pasal 60",
    ],
  },
  {
    id: "PP-55-2022-PASAL-59",
    code: "PP 55/2022 Pasal 59",
    title: "Jangka Waktu Pemanfaatan Tarif PPh Final UMKM 0,5%",
    category: "PP_55_2022",
    articleRef: "Pasal 59 ayat (1) PP No. 55 Tahun 2022",
    summary:
      "Jangka waktu tertentu pengenaan PPh Final 0,5% paling lama 7 Tahun Pajak bagi WP Orang Pribadi, 4 Tahun Pajak bagi WP Badan berbentuk koperasi/CV/firma/BUMDes/Perseroan Perorangan, dan 3 Tahun Pajak bagi WP Badan berbentuk Perseroan Terbatas (PT).",
    url: "https://peraturan.bpk.go.id/Details/234926/pp-no-55-tahun-2022",
    keywords: [
      "jangka waktu",
      "7 tahun",
      "4 tahun",
      "3 tahun",
      "cv",
      "pt",
      "koperasi",
      "pasal 59",
      "pp 55",
    ],
  },
  {
    id: "UU-HPP-PASAL-7-PPN",
    code: "UU HPP (UU 7/2021) Pasal 7 ayat (1)",
    title: "Tarif Pajak Pertambahan Nilai (PPN) 11%",
    category: "UU_HPP",
    articleRef: "Pasal 7 ayat (1) huruf a UU PPN s.t.d.t.d. UU No. 7 Tahun 2021 (UU HPP)",
    summary:
      "Tarif Pajak Pertambahan Nilai (PPN) sebesar 11% berlaku mulai 1 April 2022 atas penyerahan Barang Kena Pajak (BKP) dan/atau Jasa Kena Pajak (JKP) di dalam Daerah Pabean yang dilakukan oleh Pengusaha Kena Pajak (PKP).",
    url: "https://peraturan.bpk.go.id/Details/185162/uu-no-7-tahun-2021",
    keywords: [
      "ppn",
      "11%",
      "pkp",
      "uu hpp",
      "tarif ppn",
      "pajak pertambahan nilai",
      "keluaran",
    ],
  },
  {
    id: "UU-PPN-PASAL-9",
    code: "UU PPN Pasal 9 ayat (2)–(4) jo. UU HPP",
    title: "Mekanisme Pengkreditan PPN Masukan terhadap PPN Keluaran",
    category: "UU_HPP",
    articleRef: "Pasal 9 ayat (2), (3), dan (4) UU PPN s.t.d.t.d. UU HPP",
    summary:
      "Pajak Masukan (akun 1140) dalam suatu Masa Pajak dikreditkan dengan Pajak Keluaran (akun 2120) dalam Masa Pajak yang sama. Jika PPN Keluaran > PPN Masukan maka selisihnya merupakan PPN Kurang Bayar yang wajib disetor ke kas negara; jika PPN Masukan > PPN Keluaran maka selisihnya merupakan PPN Lebih Bayar yang dapat dikompensasikan ke Masa Pajak berikutnya.",
    url: "https://peraturan.bpk.go.id/Details/185162/uu-no-7-tahun-2021",
    keywords: [
      "ppn masukan",
      "ppn keluaran",
      "kurang bayar",
      "lebih bayar",
      "pengkreditan",
      "kompensasi",
      "pkp",
      "pasal 9",
      "1140",
      "2120",
    ],
  },
  {
    id: "PMK-18-2021-PPN",
    code: "PMK 18/PMK.03/2021",
    title: "Pelaksanaan Pengkreditan Pajak Masukan & Administrasi Faktur Pajak PKP",
    category: "PMK_PPN",
    articleRef: "Pasal 64–68 PMK No. 18/PMK.03/2021 (Pelaksanaan UU Cipta Kerja Bidang Perpajakan)",
    summary:
      "Mengatur ketentuan pengkreditan Pajak Masukan yang tercantum dalam Faktur Pajak yang memenuhi syarat formal dan material, termasuk batas waktu pengkreditan maksimal 3 Masa Pajak berikutnya setelah berakhirnya Masa Pajak pembuatan Faktur Pajak.",
    url: "https://peraturan.bpk.go.id/Details/166109/pmk-no-18pmk032021",
    keywords: [
      "pmk",
      "pmk ppn",
      "faktur pajak",
      "pajak masukan",
      "3 masa pajak",
      "pkp",
      "spt masa ppn",
    ],
  },
  {
    id: "SAK-EMKM-BAB-3-4",
    code: "SAK EMKM Bab 3 & Bab 4",
    title: "Penyajian Laporan Posisi Keuangan (Neraca) Entitas Mikro, Kecil, dan Menengah",
    category: "SAK_EMKM",
    articleRef: "SAK EMKM (IAI) Bab 3 Penyajian Laporan Keuangan & Bab 4 Laporan Posisi Keuangan",
    summary:
      "Laporan Posisi Keuangan (Neraca) menyajikan informasi mengenai Aset, Liabilitas, dan Ekuitas Entitas pada akhir Periode Akuntansi dengan memenuhi persamaan akuntansi Aset = Liabilitas + Ekuitas.",
    url: "https://web.iaiglobal.or.id/SAK-IAI/Tentang%20SAK%20EMKM",
    keywords: [
      "sak emkm",
      "neraca",
      "laporan posisi keuangan",
      "aset",
      "liabilitas",
      "ekuitas",
      "seimbang",
      "bab 4",
    ],
  },
  {
    id: "SAK-EMKM-BAB-5",
    code: "SAK EMKM Bab 5",
    title: "Penyajian Laporan Laba Rugi Entitas Mikro, Kecil, dan Menengah",
    category: "SAK_EMKM",
    articleRef: "SAK EMKM (IAI) Bab 5 Laporan Laba Rugi",
    summary:
      "Laporan Laba Rugi mencakup seluruh Pendapatan, Beban (termasuk beban pokok, beban operasional, dan beban pajak penghasilan), serta Laba atau Rugi Bersih untuk suatu Periode Akuntansi berdasarkan basis akrual.",
    url: "https://web.iaiglobal.or.id/SAK-IAI/Tentang%20SAK%20EMKM",
    keywords: [
      "sak emkm",
      "laba rugi",
      "pendapatan",
      "beban",
      "laba bersih",
      "bab 5",
      "laporan keuangan",
    ],
  },
];

function toCitation(record: RegulationRecord): TaxRegulationCitation {
  return {
    id: record.id,
    code: record.code,
    title: record.title,
    category: record.category,
    articleRef: record.articleRef,
    summary: record.summary,
    url: record.url,
  };
}

export function getRegulationCitationsByIds(
  ids: string[],
): TaxRegulationCitation[] {
  const byId = new Map(REGULATIONS_KB.map((r) => [r.id, r]));
  const result: TaxRegulationCitation[] = [];
  for (const id of ids) {
    const rec = byId.get(id);
    if (rec) result.push(toCitation(rec));
  }
  return result;
}

export function searchTaxRegulation(
  queryText: string,
  category?: TaxRegulationCategory,
): TaxRegulationCitation[] {
  const trimmed = queryText.trim().toLowerCase();
  const pool = category
    ? REGULATIONS_KB.filter((r) => r.category === category)
    : REGULATIONS_KB;

  if (!trimmed) {
    return pool.map(toCitation);
  }

  const tokens = trimmed.split(/[\s,;/]+/).filter((t) => t.length > 0);
  const scored: Array<{ record: RegulationRecord; score: number }> = [];

  for (const record of pool) {
    const haystack = [
      record.code,
      record.title,
      record.articleRef,
      record.summary,
      record.category,
      ...record.keywords,
    ]
      .join(" ")
      .toLowerCase();

    let score = 0;
    if (haystack.includes(trimmed)) {
      score += 10;
    }
    for (const token of tokens) {
      if (record.code.toLowerCase().includes(token)) score += 4;
      if (record.keywords.some((kw) => kw.includes(token))) score += 3;
      if (record.title.toLowerCase().includes(token)) score += 2;
      if (record.summary.toLowerCase().includes(token)) score += 1;
    }

    if (score > 0) {
      scored.push({ record, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => toCitation(item.record));
}
