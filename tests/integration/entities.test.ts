import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closePool, query } from "@/db/pool";
import { runMigrations } from "@/db/migrate";
import {
  createEntity,
  getEntityContext,
  listEntities,
  resetDemoWorkspace,
} from "@/services/entities";
import { getGeminiAdapter } from "@/lib/ai/gemini-adapter";

const TEST_DB_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva_test";

process.env.DATABASE_URL = TEST_DB_URL;
process.env.USE_STUB_GEMINI = "true";

describe("Entitas, SAK EMKM Daftar Akun & Reset Data Demo (Postgres Integration)", () => {
  beforeAll(async () => {
    await runMigrations();
  });

  beforeEach(async () => {
    await query("DELETE FROM entities");
  });

  afterAll(async () => {
    await closePool();
  });

  it("auto-seeds Instant Demo Mode with two synthetic Entitas (one Non-PKP, one PKP), SAK EMKM Daftar Akun, and open Periode Akuntansi", async () => {
    const entities = await listEntities();

    expect(entities).toHaveLength(2);
    const nonPkp = entities.find((e) => e.taxStatus === "NON_PKP");
    const pkp = entities.find((e) => e.taxStatus === "PKP");

    expect(nonPkp).toBeDefined();
    expect(pkp).toBeDefined();
    expect(nonPkp!.isDemoSeed).toBe(true);
    expect(pkp!.isDemoSeed).toBe(true);

    const nonPkpCtx = await getEntityContext(nonPkp!.id);
    expect(nonPkpCtx).not.toBeNull();
    const categories = new Set(nonPkpCtx!.accounts.map((a) => a.category));
    expect(categories).toEqual(
      new Set(["ASET", "LIABILITAS", "EKUITAS", "PENDAPATAN", "BEBAN"]),
    );
    expect(nonPkpCtx!.periods).toHaveLength(1);
    expect(nonPkpCtx!.periods[0].status).toBe("TERBUKA");

    const pkpCtx = await getEntityContext(pkp!.id);
    expect(pkpCtx).not.toBeNull();
    const pkpCodes = pkpCtx!.accounts.map((a) => a.code);
    expect(pkpCodes).toContain("1140"); // PPN Masukan
    expect(pkpCodes).toContain("2120"); // PPN Keluaran
    expect(pkpCtx!.periods).toHaveLength(1);
    expect(pkpCtx!.periods[0].status).toBe("TERBUKA");
  });

  it("creates a new Entitas in Postgres, seeds SAK EMKM Daftar Akun & open Periode Akuntansi, and isolates its data from other Entitas", async () => {
    const seeded = await listEntities();
    const firstSeededId = seeded[0].id;

    const created = await createEntity({
      name: "Toko Roti Melati (Test)",
      taxStatus: "PKP",
      taxpayerType: "BADAN",
      businessType: "Bakery & Retail",
    });

    expect(created.entity.name).toBe("Toko Roti Melati (Test)");
    expect(created.entity.taxStatus).toBe("PKP");
    expect(created.entity.isDemoSeed).toBe(false);
    expect(created.accounts.length).toBeGreaterThanOrEqual(15);
    expect(created.accounts.every((a) => a.entityId === created.entity.id)).toBe(true);
    expect(created.periods).toHaveLength(1);
    expect(created.periods[0].entityId).toBe(created.entity.id);
    expect(created.periods[0].status).toBe("TERBUKA");

    // Verify strict isolation between Entitas
    const allEntities = await listEntities();
    expect(allEntities).toHaveLength(3);

    const firstCtx = await getEntityContext(firstSeededId);
    const createdCtx = await getEntityContext(created.entity.id);

    const firstAccountIds = new Set(firstCtx!.accounts.map((a) => a.id));
    for (const acc of createdCtx!.accounts) {
      expect(firstAccountIds.has(acc.id)).toBe(false);
    }
    expect(firstCtx!.periods[0].id).not.toBe(createdCtx!.periods[0].id);
  });

  it("rejects invalid Entitas input cleanly", async () => {
    await expect(
      createEntity({
        name: "   ",
        taxStatus: "NON_PKP",
      }),
    ).rejects.toThrow();
  });

  it("idempotently restores the two seeded synthetic Entitas on Reset Data Demo", async () => {
    await listEntities();
    await createEntity({
      name: "CV Sementara Uji Coba",
      taxStatus: "NON_PKP",
    });

    expect(await listEntities()).toHaveLength(3);

    const reset1 = await resetDemoWorkspace();
    expect(reset1.entities).toHaveLength(2);
    expect(reset1.activeEntityId).toBe(reset1.entities[0].id);

    const reset2 = await resetDemoWorkspace();
    expect(reset2.entities).toHaveLength(2);
    expect(reset2.entities.map((e) => e.id)).toEqual(
      reset1.entities.map((e) => e.id),
    );
    expect(reset2.entities.map((e) => e.name)).toEqual(
      reset1.entities.map((e) => e.name),
    );

    const ctx = await getEntityContext(reset2.activeEntityId);
    expect(ctx!.periods).toHaveLength(1);
    expect(ctx!.periods[0].status).toBe("TERBUKA");
  });

  it("provides a deterministic stub GeminiAdapter when USE_STUB_GEMINI=true", async () => {
    const adapter = getGeminiAdapter();
    expect(adapter.isStub).toBe(true);
    const reply = await adapter.generateText("Ringkas status pembukuan");
    expect(reply.length).toBeGreaterThan(0);
  });
});
