import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

const DEFAULT_DATABASE_URL =
  "postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva";

let pool: Pool | null = null;
let poolConnectionString: string | null = null;

export function getDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    DEFAULT_DATABASE_URL
  );
}

export function getPool(): Pool {
  const connectionString = getDatabaseUrl();
  if (pool && poolConnectionString === connectionString) {
    return pool;
  }

  if (pool) {
    void pool.end();
  }

  const isRemoteSupabase =
    /supabase\.(co|com)/i.test(connectionString) &&
    !/sslmode=disable/i.test(connectionString);

  pool = new Pool({
    connectionString,
    max: 10,
    ...(isRemoteSupabase ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  poolConnectionString = connectionString;
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    const activePool = pool;
    pool = null;
    poolConnectionString = null;
    await activePool.end();
  }
}
