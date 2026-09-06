import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { H3Event } from 'h3';
export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
export async function user(event: H3Event) {
  const token = getCookie(event, 'prestige_one_session');
  if (!token) throw createError({ statusCode: 401, statusMessage: 'Please sign in.' });
  const result = await db().query('SELECT u.id,u.name,u.email,u.role FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now()', [tokenHash(token)]);
  if (!result.rows[0]) throw createError({ statusCode: 401, statusMessage: 'Your session has expired.' });
  return result.rows[0] as { id: string; name: string; email: string; role: string };
}
export async function eventAccess(event: H3Event, id: string, write = false) {
  const actor = await user(event);
  if (write && actor.role === 'viewer') throw createError({ statusCode: 403, statusMessage: 'Read-only access.' });
  if (actor.role !== 'admin') {
    const access = await db().query('SELECT 1 FROM event_access WHERE event_id=$1 AND user_id=$2', [id,actor.id]);
    if (!access.rowCount) throw createError({ statusCode: 403, statusMessage: 'Event access denied.' });
  }
  return actor;
}
export async function admin(event: H3Event) {
  const actor = await user(event);
  if (actor.role !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Administrator access required.' });
  return actor;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const actual = await promisify(scrypt)(password, salt, 64) as Buffer;
  const expected = Buffer.from(hash, 'hex');
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const hash = await promisify(scrypt)(password, salt, 64) as Buffer;
  return `${salt}:${hash.toString('hex')}`;
}
export async function startSession(event: H3Event, id: string) {
  const token = randomBytes(32).toString('hex');
  await db().query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '12 hours')", [tokenHash(token), id]);
  setCookie(event, 'prestige_one_session', token, { httpOnly: true, sameSite: 'strict', secure: !import.meta.dev, path: '/', maxAge: 43200 });
}
export async function rateLimit(event: H3Event, scope: string, max: number) {
  const ip = getRequestIP(event) || 'unknown';
  const key = tokenHash(`${scope}:${ip}`);
  const { rows } = await db().query(`INSERT INTO rate_limits(key,hits,expires_at) VALUES($1,1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN rate_limits.expires_at<now() THEN 1 ELSE rate_limits.hits+1 END, expires_at=CASE WHEN rate_limits.expires_at<now() THEN now()+interval '1 minute' ELSE rate_limits.expires_at END RETURNING hits`, [key]);
  if (rows[0].hits > max) { setHeader(event, 'Retry-After', 60); throw createError({ statusCode: 429, statusMessage: 'Too many requests. Please try again in one minute.' }); }
}
