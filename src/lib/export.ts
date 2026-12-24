import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type {
  AccountingPeriod,
  Entity,
  FinancialStatements,
  JournalEntry,
  TaxSummary,
} from "@/types/domain";

function sanitizePdfText(text: string): string {
  return text
    .replace(/\u00A0/g, " ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, "|")
    .replace(/\u2260/g, "!=")
    .replace(/\u2212/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

function formatIdrPdf(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}Rp ${formatted}`;
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const clean = sanitizePdfText(text);
  const words = clean.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

class SimplePdfWriter {
  doc: PDFDocument;
  page!: PDFPage;
  regular!: PDFFont;
  bold!: PDFFont;
  y = 0;
  readonly width = 595.28; // A4 portrait
  readonly height = 841.89;
  readonly margin = 48;

  private constructor(doc: PDFDocument) {
    this.doc = doc;
  }

  static async create(): Promise<SimplePdfWriter> {
    const doc = await PDFDocument.create();
    const writer = new SimplePdfWriter(doc);
    writer.regular = await doc.embedFont(StandardFonts.Helvetica);
    writer.bold = await doc.embedFont(StandardFonts.HelveticaBold);
    writer.addPage();
    return writer;
  }

  addPage(): void {
    this.page = this.doc.addPage([this.width, this.height]);
    this.y = this.height - this.margin;
  }

  ensureSpace(needed: number): void {
    if (this.y - needed < this.margin + 24) {
      this.addPage();
    }
  }

  get contentWidth(): number {
    return this.width - this.margin * 2;
  }

  drawHeader(title: string, entity: Entity, period: AccountingPeriod): void {
    this.page.drawText(sanitizePdfText("ARTHA SARVA — LAPORAN SAK EMKM"), {
      x: this.margin,
      y: this.y,
      size: 8.5,
      font: this.bold,
      color: rgb(0.02, 0.47, 0.34),
    });
    this.y -= 18;

    this.page.drawText(sanitizePdfText(title), {
      x: this.margin,
      y: this.y,
      size: 15,
      font: this.bold,
      color: rgb(0.06, 0.09, 0.16),
    });
    this.y -= 16;

    const subtitle = `${entity.name} | ${entity.taxStatus === "PKP" ? "PKP" : "Non-PKP"} (${entity.taxpayerType === "BADAN" ? "Wajib Pajak Badan" : "Wajib Pajak Orang Pribadi"})${entity.npwp ? ` | NPWP: ${entity.npwp}` : ""}`;
    this.page.drawText(sanitizePdfText(subtitle), {
      x: this.margin,
      y: this.y,
      size: 9,
      font: this.regular,
      color: rgb(0.28, 0.33, 0.41),
    });
    this.y -= 13;

    this.page.drawText(
      sanitizePdfText(
        `Periode Akuntansi: ${period.label} (${period.startDate} s.d. ${period.endDate}) | Status: ${period.status === "TUTUP_BUKU" ? "Tutup Buku" : "Terbuka"}`,
      ),
      {
        x: this.margin,
        y: this.y,
        size: 9,
        font: this.regular,
        color: rgb(0.28, 0.33, 0.41),
      },
    );
    this.y -= 10;

    this.page.drawLine({
      start: { x: this.margin, y: this.y },
      end: { x: this.width - this.margin, y: this.y },
      thickness: 1,
      color: rgb(0.8, 0.84, 0.88),
    });
    this.y -= 18;
  }

  drawSectionTitle(label: string): void {
    this.ensureSpace(28);
    this.page.drawText(sanitizePdfText(label), {
      x: this.margin,
      y: this.y,
      size: 11,
      font: this.bold,
      color: rgb(0.06, 0.09, 0.16),
    });
    this.y -= 14;
  }

  drawSubTitle(label: string): void {
    this.ensureSpace(20);
    this.page.drawText(sanitizePdfText(label), {
      x: this.margin,
      y: this.y,
      size: 9.5,
      font: this.bold,
      color: rgb(0.2, 0.25, 0.33),
    });
    this.y -= 13;
  }

  drawKeyValueRow(
    left: string,
    right: string,
    options?: { bold?: boolean; indent?: number; highlight?: boolean },
  ): void {
    this.ensureSpace(18);
    const font = options?.bold ? this.bold : this.regular;
    const size = options?.bold ? 9.5 : 9;
    const indent = options?.indent ?? 0;

    if (options?.highlight) {
      this.page.drawRectangle({
        x: this.margin - 4,
        y: this.y - 4,
        width: this.contentWidth + 8,
        height: 16,
        color: rgb(0.95, 0.97, 0.96),
      });
    }

    const leftText = sanitizePdfText(left);
    const rightText = sanitizePdfText(right);
    const rightWidth = font.widthOfTextAtSize(rightText, size);

    this.page.drawText(leftText, {
      x: this.margin + indent,
      y: this.y,
      size,
      font,
      color: rgb(0.09, 0.12, 0.18),
    });

    this.page.drawText(rightText, {
      x: this.width - this.margin - rightWidth,
      y: this.y,
      size,
      font,
      color: rgb(0.09, 0.12, 0.18),
    });

    this.y -= 15;
  }

  drawParagraph(text: string, size = 8.5): void {
    const lines = wrapText(text, this.regular, size, this.contentWidth);
    for (const line of lines) {
      this.ensureSpace(13);
      this.page.drawText(line, {
        x: this.margin,
        y: this.y,
        size,
        font: this.regular,
        color: rgb(0.24, 0.29, 0.37),
      });
      this.y -= 12;
    }
  }

  drawDivider(): void {
    this.ensureSpace(12);
    this.page.drawLine({
      start: { x: this.margin, y: this.y + 4 },
      end: { x: this.width - this.margin, y: this.y + 4 },
      thickness: 0.6,
      color: rgb(0.84, 0.87, 0.91),
    });
    this.y -= 10;
  }

  finalizeFooters(): Promise<Uint8Array> {
    const pages = this.doc.getPages();
    const generatedDate = new Date().toISOString().slice(0, 10);
    pages.forEach((p, idx) => {
      p.drawText(
        sanitizePdfText(
          `Dihasilkan secara deterministik oleh Artha Sarva pada ${generatedDate} | Halaman ${idx + 1} dari ${pages.length}`,
        ),
        {
          x: this.margin,
          y: 26,
          size: 7.5,
          font: this.regular,
          color: rgb(0.45, 0.5, 0.57),
        },
      );
    });
    return this.doc.save();
  }
}

export async function generateFinancialStatementsPdf(
  statements: FinancialStatements,
): Promise<Uint8Array> {
  const writer = await SimplePdfWriter.create();
  writer.drawHeader("LAPORAN KEUANGAN (SAK EMKM)", statements.entity, statements.period);

  // 1. Laporan Laba Rugi
  writer.drawSectionTitle("1. LAPORAN LABA RUGI");
  writer.drawSubTitle("Pendapatan");
  if (statements.incomeStatement.revenues.length === 0) {
    writer.drawKeyValueRow("Belum ada pendapatan terposting", formatIdrPdf(0), { indent: 8 });
  } else {
    for (const line of statements.incomeStatement.revenues) {
      writer.drawKeyValueRow(
        `${line.accountCode} - ${line.accountName}`,
        formatIdrPdf(line.balance),
        { indent: 8 },
      );
    }
  }
  writer.drawKeyValueRow(
    "Total Pendapatan",
    formatIdrPdf(statements.incomeStatement.totalRevenue),
    { bold: true },
  );
  writer.y -= 4;

  writer.drawSubTitle("Beban");
  if (statements.incomeStatement.expenses.length === 0) {
    writer.drawKeyValueRow("Belum ada beban terposting", formatIdrPdf(0), { indent: 8 });
  } else {
    for (const line of statements.incomeStatement.expenses) {
      writer.drawKeyValueRow(
        `${line.accountCode} - ${line.accountName}`,
        formatIdrPdf(line.balance),
        { indent: 8 },
      );
    }
  }
  writer.drawKeyValueRow(
    "Total Beban",
    formatIdrPdf(statements.incomeStatement.totalExpenses),
    { bold: true },
  );
  writer.drawKeyValueRow(
    "LABA (RUGI) BERSIH",
    formatIdrPdf(statements.incomeStatement.netIncome),
    { bold: true, highlight: true },
  );

  writer.y -= 10;
  writer.drawDivider();

  // 2. Laporan Posisi Keuangan (Neraca)
  writer.drawSectionTitle("2. LAPORAN POSISI KEUANGAN (NERACA)");
  const balanceText = statements.balanceSheet.isBalanced
    ? "SEIMBANG (Aset = Liabilitas + Ekuitas)"
    : `TIDAK SEIMBANG (Selisih: ${formatIdrPdf(statements.balanceSheet.difference)})`;
  writer.drawParagraph(`Status Keseimbangan Neraca: ${balanceText}`, 8.5);
  writer.y -= 4;

  writer.drawSubTitle("Aset");
  for (const line of statements.balanceSheet.assets) {
    writer.drawKeyValueRow(
      `${line.accountCode} - ${line.accountName}`,
      formatIdrPdf(line.balance),
      { indent: 8 },
    );
  }
  writer.drawKeyValueRow("Total Aset", formatIdrPdf(statements.balanceSheet.totalAssets), {
    bold: true,
    highlight: true,
  });
  writer.y -= 6;

  writer.drawSubTitle("Liabilitas");
  if (statements.balanceSheet.liabilities.length === 0) {
    writer.drawKeyValueRow("Tidak ada saldo liabilitas", formatIdrPdf(0), { indent: 8 });
  } else {
    for (const line of statements.balanceSheet.liabilities) {
      writer.drawKeyValueRow(
        `${line.accountCode} - ${line.accountName}`,
        formatIdrPdf(line.balance),
        { indent: 8 },
      );
    }
  }
  writer.drawKeyValueRow(
    "Total Liabilitas",
    formatIdrPdf(statements.balanceSheet.totalLiabilities),
    { bold: true },
  );
  writer.y -= 4;

  writer.drawSubTitle("Ekuitas");
  for (const line of statements.balanceSheet.equity) {
    writer.drawKeyValueRow(
      `${line.accountCode} - ${line.accountName}`,
      formatIdrPdf(line.balance),
      { indent: 8 },
    );
  }
  writer.drawKeyValueRow(
    "Laba (Rugi) Periode Berjalan",
    formatIdrPdf(statements.balanceSheet.currentPeriodEarnings),
    { indent: 8 },
  );
  writer.drawKeyValueRow(
    "Total Ekuitas",
    formatIdrPdf(statements.balanceSheet.totalEquity),
    { bold: true },
  );
  writer.drawKeyValueRow(
    "TOTAL LIABILITAS & EKUITAS",
    formatIdrPdf(statements.balanceSheet.totalLiabilitiesAndEquity),
    { bold: true, highlight: true },
  );

  return writer.finalizeFooters();
}

export async function generateTaxSummaryPdf(
  taxSummary: TaxSummary,
  entity: Entity,
  period: AccountingPeriod,
): Promise<Uint8Array> {
  const writer = await SimplePdfWriter.create();
  writer.drawHeader("RINGKASAN PAJAK PENDAMPING (PRELIMINARY)", entity, period);

  const statusLabel =
    taxSummary.status === "FINALIZED"
      ? `Difinalisasi oleh ${taxSummary.finalizedBy ?? "Akuntan"}`
      : taxSummary.status === "PENDING_APPROVAL"
        ? "Menunggu Persetujuan di Gerbang Persetujuan"
        : "Draf (Belum Difinalisasi)";

  writer.drawSectionTitle(
    taxSummary.taxRegime === "PPN_PKP"
      ? "REKAPITULASI PPN (PENGUSAHA KENA PAJAK)"
      : "PERHITUNGAN PPH FINAL UMKM 0,5% (PP 55/2022)",
  );

  writer.drawKeyValueRow("Status Ringkasan Pajak", statusLabel, { bold: true });
  writer.drawKeyValueRow(
    "Jenis Wajib Pajak",
    taxSummary.taxpayerType === "BADAN" ? "Wajib Pajak Badan" : "Wajib Pajak Orang Pribadi",
  );
  writer.drawKeyValueRow(
    "Peredaran Bruto (Omzet) Periode Ini",
    formatIdrPdf(taxSummary.periodGrossTurnover),
  );
  writer.drawKeyValueRow(
    "Peredaran Bruto Kumulatif Tahun Berjalan",
    formatIdrPdf(taxSummary.cumulativeAnnualTurnover),
  );

  if (taxSummary.taxRegime === "PPH_FINAL_UMKM") {
    writer.drawKeyValueRow(
      "Bagian Omzet Bebas Pajak (Batas Rp 500 jt WP OP)",
      formatIdrPdf(taxSummary.exemptTurnover),
    );
    writer.drawKeyValueRow(
      "Dasar Pengenaan Pajak (DPP)",
      formatIdrPdf(taxSummary.taxableBase),
    );
    writer.drawKeyValueRow("Tarif PPh Final UMKM", "0,5%");
    writer.drawKeyValueRow(
      "PPH FINAL UMKM TERUTANG",
      formatIdrPdf(taxSummary.netTaxPayable),
      { bold: true, highlight: true },
    );
  } else {
    writer.drawKeyValueRow("Tarif PPN (UU HPP)", "11%");
    writer.drawKeyValueRow(
      "PPN Keluaran (Akun 2120)",
      formatIdrPdf(taxSummary.ppnKeluaran),
    );
    writer.drawKeyValueRow(
      "PPN Masukan (Akun 1140)",
      formatIdrPdf(taxSummary.ppnMasukan),
    );
    const positionLabel =
      taxSummary.ppnPosition === "KURANG_BAYAR"
        ? "PPN KURANG BAYAR (SETOR)"
        : taxSummary.ppnPosition === "LEBIH_BAYAR"
          ? "PPN LEBIH BAYAR (KOMPENSASI)"
          : "PPN NIHIL";
    writer.drawKeyValueRow(
      positionLabel,
      formatIdrPdf(Math.abs(taxSummary.netTaxPayable)),
      { bold: true, highlight: true },
    );
  }

  writer.y -= 8;
  writer.drawDivider();
  writer.drawSectionTitle("CATATAN PERHITUNGAN");
  writer.drawParagraph(taxSummary.calculationNotes, 8.5);

  writer.y -= 8;
  writer.drawDivider();
  writer.drawSectionTitle("DASAR HUKUM & REFERENSI REGULASI");
  for (const cite of taxSummary.citations) {
    writer.drawSubTitle(`${cite.code} - ${cite.title}`);
    writer.drawParagraph(`${cite.articleRef}. ${cite.summary} (${cite.url})`, 8);
    writer.y -= 4;
  }

  return writer.finalizeFooters();
}

// ============================================================================
// CSV Exporters (RFC 4180 + UTF-8 BOM for Indonesian Excel compatibility)
// ============================================================================

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function generateLedgerCsv(entries: JournalEntry[]): string {
  const headers = [
    "Nomor Jurnal",
    "Tanggal",
    "Periode",
    "Deskripsi",
    "Kode Akun",
    "Nama Akun",
    "Kategori",
    "Debit",
    "Kredit",
    "Memo",
    "Status",
    "Diposting Oleh",
  ];

  const rows: Array<Array<string | number>> = [];
  for (const entry of entries) {
    for (const line of entry.lines) {
      rows.push([
        entry.entryNumber,
        entry.entryDate,
        entry.periodLabel,
        entry.description,
        line.accountCode,
        line.accountName,
        line.accountCategory,
        line.debit,
        line.credit,
        line.memo,
        entry.status,
        entry.postedBy ?? "",
      ]);
    }
  }
  return buildCsv(headers, rows);
}

export function generateIncomeStatementCsv(
  statements: FinancialStatements,
): string {
  const headers = ["Bagian", "Kode Akun", "Nama Akun", "Nominal (IDR)"];
  const rows: Array<Array<string | number>> = [];

  for (const line of statements.incomeStatement.revenues) {
    rows.push(["Pendapatan", line.accountCode, line.accountName, line.balance]);
  }
  rows.push(["Subtotal", "", "Total Pendapatan", statements.incomeStatement.totalRevenue]);

  for (const line of statements.incomeStatement.expenses) {
    rows.push(["Beban", line.accountCode, line.accountName, line.balance]);
  }
  rows.push(["Subtotal", "", "Total Beban", statements.incomeStatement.totalExpenses]);
  rows.push(["Ringkasan", "", "Laba (Rugi) Bersih", statements.incomeStatement.netIncome]);

  return buildCsv(headers, rows);
}

export function generateBalanceSheetCsv(
  statements: FinancialStatements,
): string {
  const headers = ["Bagian", "Kode Akun", "Nama Akun", "Saldo (IDR)"];
  const rows: Array<Array<string | number>> = [];

  for (const line of statements.balanceSheet.assets) {
    rows.push(["Aset", line.accountCode, line.accountName, line.balance]);
  }
  rows.push(["Subtotal", "", "Total Aset", statements.balanceSheet.totalAssets]);

  for (const line of statements.balanceSheet.liabilities) {
    rows.push(["Liabilitas", line.accountCode, line.accountName, line.balance]);
  }
  rows.push(["Subtotal", "", "Total Liabilitas", statements.balanceSheet.totalLiabilities]);

  for (const line of statements.balanceSheet.equity) {
    rows.push(["Ekuitas", line.accountCode, line.accountName, line.balance]);
  }
  rows.push([
    "Ekuitas",
    "",
    "Laba (Rugi) Periode Berjalan",
    statements.balanceSheet.currentPeriodEarnings,
  ]);
  rows.push(["Subtotal", "", "Total Ekuitas", statements.balanceSheet.totalEquity]);
  rows.push([
    "Verifikasi",
    "",
    "Total Liabilitas + Ekuitas",
    statements.balanceSheet.totalLiabilitiesAndEquity,
  ]);
  rows.push([
    "Verifikasi",
    "",
    statements.balanceSheet.isBalanced ? "Status: Seimbang" : "Status: Selisih",
    statements.balanceSheet.difference,
  ]);

  return buildCsv(headers, rows);
}

export function generateTaxSummaryCsv(
  taxSummary: TaxSummary,
  entity: Entity,
  period: AccountingPeriod,
): string {
  const headers = ["Komponen", "Nilai", "Keterangan"];
  const rows: Array<Array<string | number>> = [
    ["Entitas", entity.name, entity.npwp ?? "-"],
    ["Periode Akuntansi", period.label, `${period.startDate} s.d. ${period.endDate}`],
    ["Rezim Pajak", taxSummary.taxRegime, taxSummary.taxpayerType],
    ["Status Finalisasi", taxSummary.status, taxSummary.finalizedBy ?? "-"],
    ["Omzet Periode Ini (IDR)", taxSummary.periodGrossTurnover, "Dari Buku Besar Terposting"],
    ["Omzet Kumulatif Tahunan (IDR)", taxSummary.cumulativeAnnualTurnover, "Year-to-Date"],
  ];

  if (taxSummary.taxRegime === "PPH_FINAL_UMKM") {
    rows.push(
      ["Bagian Bebas Pajak (IDR)", taxSummary.exemptTurnover, "Batas Rp500 jt/tahun WP Orang Pribadi"],
      ["Dasar Pengenaan Pajak (IDR)", taxSummary.taxableBase, "DPP PPh Final UMKM"],
      ["Tarif PPh Final", "0.5%", "PP 55/2022"],
      ["PPh Final Terutang (IDR)", taxSummary.netTaxPayable, ""],
    );
  } else {
    rows.push(
      ["PPN Keluaran 2120 (IDR)", taxSummary.ppnKeluaran, "Tarif 11% UU HPP"],
      ["PPN Masukan 1140 (IDR)", taxSummary.ppnMasukan, "Dapat dikreditkan"],
      ["PPN Neto (IDR)", taxSummary.netTaxPayable, taxSummary.ppnPosition ?? ""],
    );
  }

  for (const cite of taxSummary.citations) {
    rows.push(["Referensi Regulasi", cite.code, `${cite.title} (${cite.url})`]);
  }

  return buildCsv(headers, rows);
}
