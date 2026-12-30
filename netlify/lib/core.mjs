import crypto from 'node:crypto';
import { getDatabase } from '@netlify/database';
import { withDefaults } from '../../maybella/app/booking.js';

let db;
// Netlify Database by default. Set DATABASE_URL to use another Postgres.
export const pool = () => (db ??= getDatabase(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {})).pool;
export const q = async (text, params = [], c = pool()) => (await c.query(text, params)).rows;

export async function tx(fn) {
  const c = await pool().connect();
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
  finally { c.release(); }
}
// One writer at a time per travel date, so two people can never take overlapping slots.
export const lockDay = (c, date) => c.query('SELECT pg_advisory_xact_lock(7262, hashtext($1))', [date]);

export async function settings(c) { const [r] = await q('SELECT data FROM maybella_settings WHERE id = 1', [], c); return withDefaults(r?.data); }

export const COLS = `id, ref, token, status, origin, to_char(trip_date, 'YYYY-MM-DD') AS date, depart, adults, children, pets, luggage, mobile, email, amount, source, note, hold_until, order_id, payment_id, refund_amount, refund_state, refund_id, mail, mail_state, boarded_at, created_at`;

export async function dayState(date, c, exceptId = 0) {
  const trips = await q(`SELECT id, origin AS "from", depart AS time FROM maybella_bookings WHERE trip_date = $1 AND id <> $2 AND (status = 'confirmed' OR (status = 'held' AND hold_until > now()))`, [date, exceptId], c);
  const blocks = await q('SELECT id, from_min AS start, to_min AS "end", note FROM maybella_blocks WHERE trip_date = $1 ORDER BY from_min', [date], c);
  return { trips, blocks };
}

export class Refusal extends Error { constructor(message, status = 400, code = '') { super(message); this.status = status; this.code = code; } }
export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
export const handle = fn => async (req, ctx) => {
  try { return await fn(req, ctx ?? {}); } catch (e) {
    if (e instanceof Refusal) return json({ error: e.message, code: e.code }, e.status);
    console.error('maybella', new URL(req.url).pathname, e); return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  }
};
export async function body(req) {
  if (!/^application\/json/.test(req.headers.get('content-type') || '')) throw new Refusal('Send JSON.', 415);
  const t = await req.text(); if (t.length > 20000) throw new Refusal('Too much data.', 413);
  try { const d = JSON.parse(t); if (d && typeof d === 'object' && !Array.isArray(d)) return d; } catch { /* below */ } throw new Refusal('That request could not be read.');
}
export const later = (ctx, p) => { const safe = Promise.resolve(p).catch(e => console.error('maybella background', e)); return ctx?.waitUntil ? void ctx.waitUntil(safe) : safe; };

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const newRef = () => 'MB-' + Array.from({ length: 6 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
export const newToken = () => crypto.randomBytes(24).toString('base64url');
export const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
export function same(a, b) { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); }
export const siteUrl = req => (process.env.MAYBELLA_SITE_URL || (req ? new URL(req.url).origin : process.env.URL) || '').replace(/\/$/, '');
