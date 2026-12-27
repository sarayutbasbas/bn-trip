import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

const globalForDb = globalThis as unknown as { bnTripPool?: Pool };

const isServerless = Boolean(process.env.VERCEL);
const configuredMax = Number(
  process.env.DATABASE_POOL_MAX ?? (isServerless ? 4 : 10),
);

export const pool =
  globalForDb.bnTripPool ??
  new Pool({
    connectionString:
      process.env.DATABASE_URL ??
      "postgresql://bntrip:bntrip_dev_password@localhost:5434/bntrip",
    max:
      Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax : 1,
    allowExitOnIdle: isServerless,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });

globalForDb.bnTripPool = pool;

// Sync dispatches the normal route handlers inside one transaction with its receipt.
const scope = new AsyncLocalStorage<{
  client: PoolClient;
  createId?: string;
  active: boolean;
  after: Array<() => Promise<void>>;
}>();
function activeScope() {
  const current = scope.getStore();
  return current?.active ? current : undefined;
}
export function syncCreateId() {
  return activeScope()?.createId ?? null;
}
export async function afterSyncCommit(fn: () => Promise<void>) {
  const state = activeScope();
  if (state) state.after.push(fn);
  else await fn();
}
export async function withSyncTransaction<T>(
  createId: string | undefined,
  run: () => Promise<T>,
) {
  const after: Array<() => Promise<void>> = [];
  const result = await transaction(async (client) => {
    const state = { client, createId, active: true, after };
    try {
      return await scope.run(state, run);
    } finally {
      state.active = false;
    }
  });
  await Promise.allSettled(after.map((fn) => fn()));
  return result;
}
export async function query<T extends QueryResultRow>(
  text: string,
  values: unknown[] = [],
) {
  return (activeScope()?.client ?? pool).query<T>(text, values);
}

export async function transaction<T>(fn: (client: PoolClient) => Promise<T>) {
  const nested = activeScope();
  if (nested) return fn(nested.client);
  const client = await pool.connect();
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
