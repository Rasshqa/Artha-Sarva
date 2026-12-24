import type {
  ExtractedDocumentData,
  SourceDocumentType,
  TaxStatus,
} from "@/types/domain";

// Minimal valid 1x1 PNG (synthetic placeholder image for demo receipts)
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

export interface SyntheticDocumentSpec {
  fileName: string;
  mimeType: string;
  documentType: SourceDocumentType;
  buffer: Buffer;
  extractedHint: ExtractedDocumentData;
}

export interface SyntheticSampleKit {
  documents: SyntheticDocumentSpec[];
  bankStatementCsv: {
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  };
}

export function buildSyntheticSampleKit(taxStatus: TaxStatus): SyntheticSampleKit {
  const isPkp = taxStatus === "PKP";
  const pngBuf = Buffer.from(TINY_PNG_BASE64, "base64");

  const receiptMainExtracted: ExtractedDocumentData = isPkp
    ? {
        vendor: "PT Distribusi Bahan Utama (Sintetis)",
        documentDate: "2026-12-18",
        invoiceNumber: "INV-DBU-2026-1218",
        lineItems: [
          {
            name: "Karton Kemasan Pengiriman B2B (200 pcs)",
            quantity: 200,
            unitPrice: 7500,
            amount: 1500000,
          },
          {
            name: "Lakban & Label Thermal Gudang (50 roll)",
            quantity: 50,
            unitPrice: 7000,
            amount: 350000,
          },
        ],
        subtotal: 1850000,
        taxAmount: 203500,
        totalAmount: 2053500,
        taxHints: [
          "Terdeteksi PPN Masukan 11% (Rp 203.500) — dapat dikreditkan untuk Entitas PKP",
        ],
        fieldConfidences: {
          vendor: 0.96,
          documentDate: 0.95,
          invoiceNumber: 0.62,
          totalAmount: 0.97,
          taxHints: 0.91,
        },
        overallConfidence: 0.882,
        lowConfidenceFields: ["invoiceNumber"],
        suggestedAccountCode: "5240",
        suggestedPaymentAccountCode: "1120",
        notes:
          "Nomor faktur tercetak agak buram pada foto nota; mohon verifikasi sebelum posting.",
      }
    : {
        vendor: "PT Roastery Nusantara Jaya (Sintetis)",
        documentDate: "2026-12-18",
        invoiceNumber: "RNJ-2612-088",
        lineItems: [
          {
            name: "Biji Kopi Arabika Gayo Roasted (10 kg)",
            quantity: 10,
            unitPrice: 145000,
            amount: 1450000,
          },
          {
            name: "Susu Oat Barista 1L (10 karton)",
            quantity: 10,
            unitPrice: 40000,
            amount: 400000,
          },
        ],
        subtotal: 1850000,
        taxAmount: 0,
        totalAmount: 1850000,
        taxHints: [
          "Entitas Non-PKP: total belanja dibebankan langsung ke HPP/Beban tanpa pengkreditan PPN Masukan",
        ],
        fieldConfidences: {
          vendor: 0.96,
          documentDate: 0.94,
          invoiceNumber: 0.61,
          totalAmount: 0.98,
          taxHints: 0.9,
        },
        overallConfidence: 0.878,
        lowConfidenceFields: ["invoiceNumber"],
        suggestedAccountCode: "5110",
        suggestedPaymentAccountCode: "1120",
        notes:
          "Nomor nota agak terpotong di tepi gambar; nominal dan pemasok terbaca jelas.",
      };

  const whatsappTransferExtracted: ExtractedDocumentData = {
    vendor: "CV Kemasan Prima Sentosa (Bukti WA Sintetis)",
    documentDate: "2026-12-19",
    invoiceNumber: "WA-TRF-20261219-01",
    lineItems: [
      {
        name: "Transfer BCA via WhatsApp — Perlengkapan Operasional & Kemasan",
        quantity: 1,
        unitPrice: 920000,
        amount: 920000,
      },
    ],
    subtotal: 920000,
    taxAmount: 0,
    totalAmount: 920000,
    taxHints: isPkp
      ? ["Bukti transfer WhatsApp tanpa Faktur Pajak; PPN Masukan tidak dapat dikreditkan"]
      : ["Pembayaran operasional Non-PKP via transfer Bank BCA"],
    fieldConfidences: {
      vendor: 0.92,
      documentDate: 0.95,
      invoiceNumber: 0.84,
      totalAmount: 0.97,
      taxHints: 0.72,
    },
    overallConfidence: 0.88,
    lowConfidenceFields: ["taxHints"],
    suggestedAccountCode: "5240",
    suggestedPaymentAccountCode: "1120",
    notes:
      "Tangkapan layar bukti transfer WhatsApp berhasil diekstrak; pastikan kategori pajak sesuai.",
  };

  // Deliberate duplicate receipt (different file bytes slightly so both hash & semantic detection can be tested,
  // or exact same bytes for exact duplicate detection — we use exact same bytes + duplicate name!)
  const documents: SyntheticDocumentSpec[] = [
    {
      fileName: isPkp
        ? "sampel-faktur-distribusi-2026-12-18.png"
        : "sampel-nota-roastery-2026-12-18.png",
      mimeType: "image/png",
      documentType: isPkp ? "INVOICE" : "RECEIPT",
      buffer: Buffer.concat([pngBuf, Buffer.from("SYNTHETIC-RECEIPT-A")]),
      extractedHint: receiptMainExtracted,
    },
    {
      fileName: isPkp
        ? "sampel-faktur-distribusi-2026-12-18-DUPLIKAT.png"
        : "sampel-nota-roastery-2026-12-18-DUPLIKAT.png",
      mimeType: "image/png",
      documentType: isPkp ? "INVOICE" : "RECEIPT",
      buffer: Buffer.concat([pngBuf, Buffer.from("SYNTHETIC-RECEIPT-A")]),
      extractedHint: receiptMainExtracted,
    },
    {
      fileName: "sampel-bukti-transfer-wa-2026-12-19.png",
      mimeType: "image/png",
      documentType: "TRANSFER_PROOF",
      buffer: Buffer.concat([pngBuf, Buffer.from("SYNTHETIC-WA-TRANSFER")]),
      extractedHint: whatsappTransferExtracted,
    },
  ];

  // Messy BCA-style CSV with Indonesian preamble, matching seeded Buku Besar entries,
  // ONE deliberate amount mismatch, and ONE unmatched bank admin fee!
  const bcaCsvContent = isPkp
    ? [
        `"Informasi Rekening - Bank BCA Bisnis (SINTETIS)"`,
        `"No. Rekening",": 8820192837"`,
        `"Nama",": CV DAGANG SEJAHTERA MANDIRI (DEMO)"`,
        `"Periode",": 01/12/2026 - 31/12/2026"`,
        ``,
        `Tanggal,Keterangan,Cabang,Jumlah,Saldo`,
        `'06/12/2026,"TRSF E-BANKING DB 0612/FTSCY/WS95011 PEMASOK GROSIR PKP",0000,"22.200.000,00 DB","62.800.000,00"`,
        `'12/12/2026,"TRSF E-BANKING CR 1212/FTSCY/WS95022 PELUNASAN DISTRIBUSI B2B",0000,"44.400.000,00 CR","107.200.000,00"`,
        `'16/12/2026,"TRSF E-BANKING DB 1612/FTSCY/WS95033 GAJI STAF & GUDANG (SELISIH)",0000,"11.450.000,00 DB","95.750.000,00"`,
        `'20/12/2026,"BIAYA ADM BULANAN REKENING BCA",0000,"35.000,00 DB","95.715.000,00"`,
      ].join("\n")
    : [
        `"Informasi Rekening - Bank BCA (SINTETIS)"`,
        `"No. Rekening",": 5210948271"`,
        `"Nama",": WARUNG KOPI NUSANTARA (DEMO)"`,
        `"Periode",": 01/12/2026 - 31/12/2026"`,
        ``,
        `Tanggal,Keterangan,Cabang,Jumlah,Saldo`,
        `'05/12/2026,"TRSF E-BANKING DB 0512/FTSCY/WS95011 PEMASOK BAHAN BAKU KOPI",0000,"6.500.000,00 DB","28.500.000,00"`,
        `'10/12/2026,"CR QRIS SETTLEMENT PENJUALAN KEDAI MINGGU 1-2",0000,"14.500.000,00 CR","43.000.000,00"`,
        `'15/12/2026,"TRSF E-BANKING DB 1512/FTSCY/WS95044 SEWA RUKO & UTILITAS (SELISIH)",0000,"5.850.000,00 DB","37.150.000,00"`,
        `'20/12/2026,"BIAYA ADM BULANAN REKENING BCA",0000,"35.000,00 DB","37.115.000,00"`,
      ].join("\n");

  return {
    documents,
    bankStatementCsv: {
      fileName: "sampel-mutasi-bca-desember-2026.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(bcaCsvContent, "utf8"),
    },
  };
}
