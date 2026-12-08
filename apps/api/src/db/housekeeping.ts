import { lt } from 'drizzle-orm';
import type { Db } from './client';
import { authCodes, sessions } from './schema';

/** Login codes stay a day past their expiry, so a late attempt still meets its own (expired) code, not a stranger's. */
const CODE_GRACE_MS = 86_400_000;

/**
 * Removes what can no longer be used: sessions past their expiry and old login codes. Neither is ever read again
 * once expired, so without this both tables only grow.
 */
export async function sweep(db: Db, now = new Date()): Promise<{ sessions: number; codes: number }> {
  const s = await db.delete(sessions).where(lt(sessions.expiresAt, now)).returning({ id: sessions.id });
  const c = await db
    .delete(authCodes)
    .where(lt(authCodes.expiresAt, new Date(now.getTime() - CODE_GRACE_MS)))
    .returning({ id: authCodes.id });
  return { sessions: s.length, codes: c.length };
}

/** Sweeps once at start and then every few hours; returns a stop function for a clean shutdown. */
export function startHousekeeping(
  db: Db,
  log: { info: (o: object, m: string) => void; warn: (o: object, m: string) => void },
  everyMs = 6 * 3_600_000,
): () => void {
  const run = () =>
    sweep(db).then(
      (n) => (n.sessions || n.codes) && log.info(n, 'housekeeping: removed expired rows'),
      (err) => log.warn({ err: String(err) }, 'housekeeping failed'),
    );
  void run();
  const t = setInterval(run, everyMs);
  t.unref();
  return () => clearInterval(t);
}
