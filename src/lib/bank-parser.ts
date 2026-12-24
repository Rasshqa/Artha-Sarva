import { inflateRawSync } from "node:zlib";
import { z } from "zod";
import { getGeminiAdapter } from "@/lib/ai/gemini-adapter";
import type { BankMutationDirection } from "@/types/domain";

export interface ParsedBankMutationRow {
  bankName: string;
  mutationDate: string; // YYYY-MM-DD
  description: string;
  referenceNo: string;
  direction: BankMutationDirection;
  amount: number;
  balanceAfter: number | null;
  rawRow: Record<string, string>;
}

const columnMappingSchema = z.object({
  bankName: z.string().min(1),
  headerRowIndex: z.number().int().min(0),
  dateCol: z.number().int().min(0),
  descriptionCol: z.number().int().min(0),
  amountCol: z.number().int().min(-1).nullable().optional(),
  directionCol: z.number().int().min(-1).nullable().optional(),
  debitCol: z.number().int().min(-1).nullable().optional(),
  creditCol: z.number().int().min(-1).nullable().optional(),
  balanceCol: z.number().int().min(-1).nullable().optional(),
  referenceCol: z.number().int().min(-1).nullable().optional(),
});

type ColumnMapping = z.infer<typeof columnMappingSchema>;

function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 15);
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  for (const line of lines) {
    commas += (line.match(/,/g) ?? []).length;
    semis += (line.match(/;/g) ?? []).length;
    tabs += (line.match(/\t/g) ?? []).length;
  }
  if (semis > commas && semis >= tabs) return ";";
  if (tabs > commas && tabs > semis) return "\t";
  return ",";
}

export function parseCsvToGrid(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(cleaned);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\r") {
      // skip CR
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }

  return rows;
}

// --- Lightweight ZIP + XLSX reader (zero external dependencies) ---

const MAX_ZIP_ENTRIES = 100;
const MAX_ZIP_TOTAL_UNCOMPRESSED = 16 * 1024 * 1024; // 16 MB
const REQUIRED_XLSX_ENTRY_RE =
  /^(xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/workbook\.xml)$/i;

function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  if (buffer.length < 22) {
    throw new Error("File XLSX tidak valid (header ZIP tidak ditemukan)");
  }
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0 || eocdOffset + 22 > buffer.length) {
    throw new Error("File XLSX tidak valid (header ZIP tidak ditemukan)");
  }

  const cdCount = buffer.readUInt16LE(eocdOffset + 10);
  let cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (cdCount > MAX_ZIP_ENTRIES) {
    throw new Error(
      `File XLSX melebihi batas maksimum entri ZIP (${MAX_ZIP_ENTRIES})`,
    );
  }
  if (cdCount > 0 && cdOffset >= buffer.length) {
    throw new Error("File XLSX tidak valid (offset direktori ZIP di luar batas)");
  }

  let totalDecompressed = 0;

  for (let i = 0; i < cdCount; i++) {
    if (cdOffset + 46 > buffer.length) {
      throw new Error("File XLSX rusak atau terpotong (header entri ZIP tidak lengkap)");
    }
    if (buffer.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error("File XLSX tidak valid (signature direktori ZIP salah)");
    }
    const method = buffer.readUInt16LE(cdOffset + 10);
    const compressedSize = buffer.readUInt32LE(cdOffset + 20);
    const uncompressedSize = buffer.readUInt32LE(cdOffset + 24);
    const nameLen = buffer.readUInt16LE(cdOffset + 28);
    const extraLen = buffer.readUInt16LE(cdOffset + 30);
    const commentLen = buffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);

    const cdEntryEnd = cdOffset + 46 + nameLen + extraLen + commentLen;
    if (cdEntryEnd > buffer.length) {
      throw new Error("File XLSX rusak atau terpotong (metadata entri ZIP melebihi ukuran file)");
    }
    const name = buffer
      .subarray(cdOffset + 46, cdOffset + 46 + nameLen)
      .toString("utf8");
    cdOffset = cdEntryEnd;

    if (!REQUIRED_XLSX_ENTRY_RE.test(name)) {
      continue;
    }

    if (localHeaderOffset + 30 > buffer.length) {
      throw new Error("File XLSX rusak atau terpotong (header lokal ZIP di luar batas)");
    }
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error("File XLSX tidak valid (signature header lokal ZIP salah)");
    }
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    if (dataStart < 0 || dataStart + compressedSize > buffer.length) {
      throw new Error("File XLSX rusak atau terpotong (data entri ZIP melebihi ukuran file)");
    }

    const remainingBudget = MAX_ZIP_TOTAL_UNCOMPRESSED - totalDecompressed;
    if (remainingBudget <= 0 || uncompressedSize > remainingBudget) {
      throw new Error(
        "File XLSX melebihi batas ukuran dekompresi aman (maksimal 16 MB)",
      );
    }

    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    let data: Buffer;
    if (method === 0) {
      if (compressed.length > remainingBudget) {
        throw new Error(
          "File XLSX melebihi batas ukuran dekompresi aman (maksimal 16 MB)",
        );
      }
      data = Buffer.from(compressed);
    } else if (method === 8) {
      try {
        data = inflateRawSync(compressed, { maxOutputLength: remainingBudget });
      } catch {
        throw new Error(
          "File XLSX gagal didekompresi atau melebihi batas aman (maksimal 16 MB)",
        );
      }
    } else {
      continue;
    }

    totalDecompressed += data.length;
    if (totalDecompressed > MAX_ZIP_TOTAL_UNCOMPRESSED) {
      throw new Error(
        "File XLSX melebihi batas ukuran dekompresi aman (maksimal 16 MB)",
      );
    }
    entries.set(name, data);
  }

  return entries;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, "").toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

export function parseXlsxToGrid(buffer: Buffer): string[][] {
  const entries = readZipEntries(buffer);
  const sharedStrings: string[] = [];

  const ssBuf = entries.get("xl/sharedStrings.xml");
  if (ssBuf) {
    const ssXml = ssBuf.toString("utf8");
    const siMatches = ssXml.matchAll(/<si[\s>][\s\S]*?<\/si>/g);
    for (const match of siMatches) {
      const texts = Array.from(match[0].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map(
        (m) => decodeXmlEntities(m[1]),
      );
      sharedStrings.push(texts.join(""));
    }
  }

  const sheetKey =
    Array.from(entries.keys()).find((k) =>
      /^xl\/worksheets\/sheet1\.xml$/i.test(k),
    ) ??
    Array.from(entries.keys()).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));

  if (!sheetKey) {
    throw new Error("Worksheet XLSX tidak ditemukan");
  }

  const sheetXml = entries.get(sheetKey)!.toString("utf8");
  const rows: string[][] = [];

  for (const rowMatch of sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowContent = rowMatch[1];
    const cells: string[] = [];

    for (const cellMatch of rowContent.matchAll(
      /<c\b([^>]*)>([\s\S]*?)<\/c>/g,
    )) {
      const attrs = cellMatch[1];
      const inner = cellMatch[2];
      const refMatch = attrs.match(/r="([A-Z]+\d+)"/i);
      const typeMatch = attrs.match(/t="([^"]+)"/i);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : cells.length;
      const cellType = typeMatch?.[1] ?? "";

      let value = "";
      if (cellType === "s") {
        const vMatch = inner.match(/<v>(\d+)<\/v>/);
        if (vMatch) value = sharedStrings[Number(vMatch[1])] ?? "";
      } else if (cellType === "inlineStr") {
        const tMatches = Array.from(inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g));
        value = tMatches.map((m) => decodeXmlEntities(m[1])).join("");
      } else {
        const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
        if (vMatch) value = decodeXmlEntities(vMatch[1]);
      }

      while (cells.length <= colIdx) cells.push("");
      cells[colIdx] = value.trim();
    }

    if (cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
  }

  return rows;
}

// --- Helper to build a valid minimal XLSX buffer (for tests & sample export) ---

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function colIndexToLetter(index: number): string {
  let n = index + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

export function buildSimpleXlsxBuffer(rows: string[][]): Buffer {
  const sheetRowsXml = rows
    .map((row, rIdx) => {
      const cellsXml = row
        .map((val, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rIdx + 1}`;
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join("");

  const files: Array<{ name: string; content: Buffer }> = [
    {
      name: "[Content_Types].xml",
      content: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
      ),
    },
    {
      name: "_rels/.rels",
      content: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
    },
    {
      name: "xl/workbook.xml",
      content: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Mutasi" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
    },
    {
      name: "xl/worksheets/sheet1.xml",
      content: Buffer.from(
        `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRowsXml}</sheetData></worksheet>`,
      ),
    },
  ];

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const crc = crc32(file.content);
    const size = file.content.length;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); // store
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(size, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, file.content);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(size, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralParts.push(central);
    offset += local.length + file.content.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

// --- Deterministic Indonesian bank header & value normalization ---

function detectBankName(grid: string[][], fileName: string): string {
  const sample = `${fileName} ${grid
    .slice(0, 8)
    .map((r) => r.join(" "))
    .join(" ")}`.toUpperCase();
  if (sample.includes("MANDIRI")) return "Bank Mandiri";
  if (sample.includes("BRI")) return "Bank BRI";
  if (sample.includes("BNI")) return "Bank BNI";
  if (sample.includes("BSI")) return "Bank BSI";
  return "Bank BCA";
}

function buildDeterministicMapping(
  grid: string[][],
  fileName: string,
): ColumnMapping {
  const bankName = detectBankName(grid, fileName);
  let headerRowIndex = 0;

  for (let i = 0; i < Math.min(grid.length, 20); i++) {
    const joined = grid[i].join(" ").toLowerCase();
    const hasDate = /\b(tanggal|tgl|date|posting)\b/.test(joined);
    const hasDesc = /\b(keterangan|uraian|remark|deskripsi|berita|transaksi)\b/.test(
      joined,
    );
    const hasMoney = /\b(jumlah|mutasi|debit|debet|kredit|credit|nominal|saldo)\b/.test(
      joined,
    );
    if (hasDate && (hasDesc || hasMoney)) {
      headerRowIndex = i;
      break;
    }
  }

  const headers = (grid[headerRowIndex] ?? []).map((h) => h.toLowerCase().trim());

  const findCol = (patterns: RegExp[]): number | null => {
    for (const p of patterns) {
      const idx = headers.findIndex((h) => p.test(h));
      if (idx >= 0) return idx;
    }
    return null;
  };

  const dateCol = findCol([/tanggal|tgl|date/]) ?? 0;
  const descriptionCol =
    findCol([/keterangan|uraian|remark|deskripsi|berita/]) ??
    Math.min(1, Math.max(0, headers.length - 1));
  const debitCol = findCol([/mutasi\s*deb|debit|debet|uang\s*keluar|keluar/]);
  const creditCol = findCol([/mutasi\s*kred|kredit|credit|uang\s*masuk|masuk/]);
  const amountCol =
    debitCol !== null && creditCol !== null
      ? null
      : findCol([/jumlah|nominal|mutasi|amount/]);
  const directionCol = findCol([/tipe|jenis|db\/cr|cr\/db|dc|arah/]);
  const balanceCol = findCol([/saldo|balance/]);
  const referenceCol = findCol([/ref|cabang|cbg|no\.?\s*dok/]);

  return {
    bankName,
    headerRowIndex,
    dateCol,
    descriptionCol,
    amountCol,
    directionCol,
    debitCol,
    creditCol,
    balanceCol,
    referenceCol,
  };
}

export function parseIndonesianAmount(raw: string): {
  amount: number;
  inlineDirection: BankMutationDirection | null;
} {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed || trimmed === "-" || trimmed === "0" || trimmed === "0,00" || trimmed === "0.00") {
    return { amount: 0, inlineDirection: null };
  }

  let inlineDirection: BankMutationDirection | null = null;
  if (/\bDB\b|DEBIT|DEBET/.test(trimmed)) inlineDirection = "DB";
  else if (/\bCR\b|CREDIT|KREDIT/.test(trimmed)) inlineDirection = "CR";

  let numStr = trimmed
    .replace(/RP\.?/gi, "")
    .replace(/\b(DB|CR|DEBIT|DEBET|CREDIT|KREDIT)\b/gi, "")
    .replace(/\s+/g, "");

  if (numStr.startsWith("-")) {
    inlineDirection = inlineDirection ?? "DB";
    numStr = numStr.slice(1);
  } else if (numStr.startsWith("+")) {
    inlineDirection = inlineDirection ?? "CR";
    numStr = numStr.slice(1);
  }

  // Handle Indonesian vs US decimal separators:
  // "1.500.000,00" -> "1500000.00"
  // "1,500,000.00" -> "1500000.00"
  // "1.500.000"    -> "1500000"
  const lastComma = numStr.lastIndexOf(",");
  const lastDot = numStr.lastIndexOf(".");
  if (lastComma > lastDot) {
    // comma is decimal separator
    numStr = numStr.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    // check if dot is thousands separator (e.g. "1.500.000")
    const afterDot = numStr.slice(lastDot + 1);
    if (afterDot.length === 3 && (numStr.match(/\./g) ?? []).length >= 1) {
      numStr = numStr.replace(/\./g, "").replace(/,/g, "");
    } else {
      numStr = numStr.replace(/,/g, "");
    }
  } else {
    numStr = numStr.replace(/[.,]/g, "");
  }

  const parsed = Number(numStr);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { amount: 0, inlineDirection };
  }
  return { amount: Math.round(parsed * 100) / 100, inlineDirection };
}

export function parseIndonesianDate(
  raw: string,
  defaultYear = 2026,
): string | null {
  const s = raw.trim().replace(/^'+/, "");
  if (!s || /^pend/i.test(s) || /^saldo/i.test(s) || /^total/i.test(s)) {
    return null;
  }

  // YYYY-MM-DD
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy4 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy4) {
    return `${dmy4[3]}-${dmy4[2].padStart(2, "0")}-${dmy4[1].padStart(2, "0")}`;
  }

  // DD/MM/YY
  const dmy2 = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2})$/);
  if (dmy2) {
    return `20${dmy2[3]}-${dmy2[2].padStart(2, "0")}-${dmy2[1].padStart(2, "0")}`;
  }

  // DD/MM (BCA e-Banking CSV format)
  const dm = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (dm) {
    return `${defaultYear}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
  }

  // Excel serial date (e.g. 46362 -> 2026-12-06)
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Math.floor(Number(s));
    if (serial > 30000 && serial < 70000) {
      const utcMs = (serial - 25569) * 86400 * 1000;
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) {
        return d.toISOString().slice(0, 10);
      }
    }
  }

  return null;
}

export async function parseBankStatementBuffer(params: {
  buffer: Buffer;
  fileName: string;
  mimeType?: string;
  defaultYear?: number;
}): Promise<{ bankName: string; rows: ParsedBankMutationRow[] }> {
  const lower = params.fileName.toLowerCase();
  const isXlsx =
    lower.endsWith(".xlsx") ||
    params.mimeType ===
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    (params.buffer.length >= 4 &&
      params.buffer[0] === 0x50 &&
      params.buffer[1] === 0x4b);

  const grid = isXlsx
    ? parseXlsxToGrid(params.buffer)
    : parseCsvToGrid(params.buffer.toString("utf8"));

  if (grid.length < 2) {
    throw new Error("File mutasi bank kosong atau tidak memiliki baris transaksi");
  }

  const fallbackMapping = buildDeterministicMapping(grid, params.fileName);
  const previewRows = grid.slice(0, 12).map((r, i) => `Row ${i}: ${JSON.stringify(r)}`);

  const adapter = getGeminiAdapter();
  const mapping = await adapter.generateStructured({
    system:
      "Anda adalah Agen Pembukuan Indonesia. Petakan indeks kolom mutasi bank BCA/Mandiri/BRI dari preview tabel berikut.",
    prompt: `Nama file: ${params.fileName}\nPreview 12 baris pertama:\n${previewRows.join("\n")}\n\nKembalikan indeks kolom (0-based) untuk tanggal, keterangan, debit/kredit atau jumlah+arah, saldo, dan referensi.`,
    schema: columnMappingSchema,
    fallback: fallbackMapping,
  });

  const headers = grid[mapping.headerRowIndex] ?? [];
  const defaultYear = params.defaultYear ?? 2026;
  const parsedRows: ParsedBankMutationRow[] = [];

  for (let i = mapping.headerRowIndex + 1; i < grid.length; i++) {
    const row = grid[i];
    if (!row || row.length === 0) continue;

    const rawDate = row[mapping.dateCol] ?? "";
    const mutationDate = parseIndonesianDate(rawDate, defaultYear);
    if (!mutationDate) continue;

    const description = (row[mapping.descriptionCol] ?? "").trim();
    if (!description || /^saldo\s+(awal|akhir)/i.test(description)) continue;

    let amount = 0;
    let direction: BankMutationDirection = "DB";

    const hasSplitCols =
      mapping.debitCol !== null &&
      mapping.debitCol !== undefined &&
      mapping.debitCol >= 0 &&
      mapping.creditCol !== null &&
      mapping.creditCol !== undefined &&
      mapping.creditCol >= 0;

    if (hasSplitCols) {
      const dbParsed = parseIndonesianAmount(row[mapping.debitCol!] ?? "");
      const crParsed = parseIndonesianAmount(row[mapping.creditCol!] ?? "");
      if (crParsed.amount > 0) {
        amount = crParsed.amount;
        direction = "CR";
      } else if (dbParsed.amount > 0) {
        amount = dbParsed.amount;
        direction = "DB";
      }
    } else if (
      mapping.amountCol !== null &&
      mapping.amountCol !== undefined &&
      mapping.amountCol >= 0
    ) {
      const parsed = parseIndonesianAmount(row[mapping.amountCol] ?? "");
      amount = parsed.amount;
      if (parsed.inlineDirection) {
        direction = parsed.inlineDirection;
      } else if (
        mapping.directionCol !== null &&
        mapping.directionCol !== undefined &&
        mapping.directionCol >= 0
      ) {
        const dirCell = (row[mapping.directionCol] ?? "").toUpperCase();
        direction = /CR|KREDIT|CREDIT|MASUK/.test(dirCell) ? "CR" : "DB";
      }
    }

    if (amount <= 0) continue;

    let balanceAfter: number | null = null;
    if (
      mapping.balanceCol !== null &&
      mapping.balanceCol !== undefined &&
      mapping.balanceCol >= 0 &&
      row[mapping.balanceCol]
    ) {
      const bal = parseIndonesianAmount(row[mapping.balanceCol]);
      if (bal.amount > 0) balanceAfter = bal.amount;
    }

    const referenceNo =
      mapping.referenceCol !== null &&
      mapping.referenceCol !== undefined &&
      mapping.referenceCol >= 0
        ? (row[mapping.referenceCol] ?? "").trim()
        : "";

    const rawRow: Record<string, string> = {};
    for (let c = 0; c < row.length; c++) {
      rawRow[headers[c] || `col_${c}`] = row[c];
    }

    parsedRows.push({
      bankName: mapping.bankName,
      mutationDate,
      description,
      referenceNo,
      direction,
      amount,
      balanceAfter,
      rawRow,
    });
  }

  if (parsedRows.length === 0) {
    throw new Error(
      "Tidak ada baris Mutasi Bank yang valid ditemukan pada file yang diunggah",
    );
  }

  return { bankName: mapping.bankName, rows: parsedRows };
}
