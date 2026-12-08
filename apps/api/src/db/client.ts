import pg from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;
export interface Database {
  db: Db;
  pool: pg.Pool;
  close(): Promise<void>;
}

export function connect(url: string): Database {
  const pool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000 });
  // an idle connection the database dropped (a restart, a network blip) must not take the whole API down with it;
  // the pool replaces it on the next query
  pool.on('error', (err) => console.warn('database connection lost', String(err)));
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}
