import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sweep } from '../src/db/housekeeping';
import { authCodes, sessions, users } from '../src/db/schema';
import { harness, type Harness } from './helpers';

let h: Harness;
beforeAll(async () => {
  h = await harness();
});
afterAll(async () => {
  await h.close();
});

describe('housekeeping', () => {
  it('removes expired sessions and old login codes, and keeps everything still in use', async () => {
    const db = h.db.db;
    const now = new Date('2026-12-01T12:00:00Z');
    const hours = (n: number) => new Date(now.getTime() + n * 3_600_000);
    const [u] = await db
      .insert(users)
      .values({ username: 'keeper', provider: 'password', passwordHash: 'x' })
      .returning();
    await db.insert(sessions).values([
      { id: 'gone', userId: u.id, expiresAt: hours(-1) },
      { id: 'live', userId: u.id, expiresAt: hours(1) },
    ]);
    await db.insert(authCodes).values([
      { email: 'a@example.com', codeHash: 'h1', expiresAt: hours(-30) }, // a day and more past its expiry
      { email: 'a@example.com', codeHash: 'h2', expiresAt: hours(-2) }, // just expired: kept a while longer
      { email: 'a@example.com', codeHash: 'h3', expiresAt: hours(1) },
    ]);
    expect(await sweep(db, now)).toEqual({ sessions: 1, codes: 1 });
    const left = await db.execute(
      sql`select (select string_agg(id, ',' order by id) from sessions) s, (select string_agg(code_hash, ',' order by code_hash) from auth_codes) c`,
    );
    expect(left.rows[0]).toEqual({ s: 'live', c: 'h2,h3' });
    expect(await sweep(db, now)).toEqual({ sessions: 0, codes: 0 });
  });
});
