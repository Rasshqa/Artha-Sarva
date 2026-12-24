import type { PoolClient } from "pg";
import { query } from "@/db/pool";
import { ensureDemoSeeded } from "@/db/seed";
import type { AuditLog } from "@/types/domain";

export interface WriteAuditLogInput {
  entityId: string;
  actor: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  rationale?: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

interface AuditLogRow {
  id: string;
  entity_id: string;
  actor: string;
  action: string;
  target_type: string;
  target_id: string | null;
  rationale: string;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: Date | string;
}

function mapAuditLog(row: AuditLogRow): AuditLog {
  return {
    id: row.id,
    entityId: row.entity_id,
    actor: row.actor,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    rationale: row.rationale,
    beforeState: row.before_state,
    afterState: row.after_state,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

export async function writeAuditLog(
  client: PoolClient,
  input: WriteAuditLogInput,
): Promise<AuditLog> {
  const res = await client.query<AuditLogRow>(
    `INSERT INTO audit_logs (
       entity_id, actor, action, target_type, target_id,
       rationale, before_state, after_state
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb)
     RETURNING id, entity_id, actor, action, target_type, target_id,
               rationale, before_state, after_state, created_at`,
    [
      input.entityId,
      input.actor.trim() || "Akuntan",
      input.action,
      input.targetType,
      input.targetId ?? null,
      input.rationale ?? "",
      input.beforeState ? JSON.stringify(input.beforeState) : null,
      input.afterState ? JSON.stringify(input.afterState) : null,
    ],
  );
  return mapAuditLog(res.rows[0]);
}

export async function listAuditLogs(
  entityId: string,
  limit = 100,
): Promise<AuditLog[]> {
  await ensureDemoSeeded();
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 500);
  const res = await query<AuditLogRow>(
    `SELECT id, entity_id, actor, action, target_type, target_id,
            rationale, before_state, after_state, created_at
     FROM audit_logs
     WHERE entity_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2`,
    [entityId, safeLimit],
  );
  return res.rows.map(mapAuditLog);
}
