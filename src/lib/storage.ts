import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageBackend } from "@/types/domain";

const LOCAL_STORAGE_ROOT = process.env.VERCEL
  ? path.join("/tmp", "artha-sarva-storage")
  : path.join(process.cwd(), ".local-storage");
const DEFAULT_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "dokumen-sumber";

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "dokumen";
}

function assertSafeSegment(value: string, label: string): void {
  if (!value || value.includes("..") || value.includes("/") || value.includes("\\")) {
    throw new Error(`${label} tidak valid untuk path penyimpanan`);
  }
}

function resolveLocalStoragePath(storagePath: string): string {
  const root = path.resolve(LOCAL_STORAGE_ROOT);
  const resolved = path.resolve(LOCAL_STORAGE_ROOT, storagePath);
  if (!resolved.startsWith(root + path.sep)) {
    throw new Error("Path penyimpanan berada di luar direktori yang diizinkan");
  }
  return resolved;
}

function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  )?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return { url: url.replace(/\/+$/, ""), serviceKey };
}

export interface StoredFileResult {
  storagePath: string;
  storageBackend: StorageBackend;
}

export async function storeSourceDocumentFile(params: {
  entityId: string;
  documentId: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<StoredFileResult> {
  assertSafeSegment(params.entityId, "entityId");
  assertSafeSegment(params.documentId, "documentId");
  const safeName = sanitizeFileName(params.fileName);
  const storagePath = `${params.entityId}/${params.documentId}-${safeName}`;
  const supabase = getSupabaseConfig();

  if (supabase) {
    const uploadUrl = `${supabase.url}/storage/v1/object/${DEFAULT_BUCKET}/${storagePath}`;
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${supabase.serviceKey}`,
        apikey: supabase.serviceKey,
        "Content-Type": params.mimeType || "application/octet-stream",
        "x-upsert": "true",
      },
      body: new Uint8Array(params.buffer),
    });

    if (res.ok) {
      return { storagePath, storageBackend: "SUPABASE" };
    }
    // Fall back to local storage if bucket is not provisioned yet in demo/dev
    console.warn(
      `Supabase Storage upload failed (${res.status}), falling back to local storage`,
    );
  }

  const localPath = resolveLocalStoragePath(storagePath);
  await mkdir(path.dirname(localPath), { recursive: true });
  await writeFile(localPath, params.buffer);
  return { storagePath, storageBackend: "LOCAL" };
}

export async function readSourceDocumentFile(
  storagePath: string,
  storageBackend: StorageBackend,
): Promise<Buffer> {
  if (storageBackend === "SUPABASE") {
    const supabase = getSupabaseConfig();
    if (supabase) {
      const url = `${supabase.url}/storage/v1/object/${DEFAULT_BUCKET}/${storagePath}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${supabase.serviceKey}`,
          apikey: supabase.serviceKey,
        },
      });
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer());
      }
    }
  }
  const localPath = resolveLocalStoragePath(storagePath);
  return readFile(localPath);
}
