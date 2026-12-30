// Everything behind the crew password.
import { handle, json, body, q, tx, lockDay, settings, dayState, COLS, Refusal, siteUrl, later } from '../lib/core.mjs';
import { canBook, readTrip, insert, cancel } from '../lib/bookings.mjs';
import { configured } from '../lib/razorpay.mjs';
import { sendDue, mailConfigured } from '../lib/mail.mjs';
import { isCrew, cookie } from '../lib/crew.mjs';
import { conflict, isDate, withDefaults, emailOk, phoneOk, indiaNow } from '../../maybella/app/booking.js';

const int = (v, min, max, name) => { if (!Number.isInteger(v) || v < min || v > max) throw new Refusal(`Check "${name}".`); return v; }, str = (v, max) => String(v ?? '').trim().slice(0, max);
const row = b => ({ id: b.id, ref: b.ref, status: b.status, from: b.origin, date: b.date, time: b.depart, adults: b.adults, children: b.children, pets: b.pets, luggage: b.luggage, mobile: b.mobile, email: b.email, amount: b.amount, source: b.source, note: b.note, payment: b.payment_id, refund: b.refund_amount, refundState: b.refund_state, mail: b.mail_state, boarded: b.boarded_at, token: b.token });

function readSettings(d) {
  const money = (o, name) => ({ MUM: int(o?.MUM, 0, 1e8, name), MAN: int(o?.MAN, 0, 1e8, name) });
  const s = { fare: money(d.fare, 'Fare'), weekendFare: money(d.weekendFare, 'Weekend fare'), open: int(d.open, 0, 1410, 'First departure'), close: int(d.close, 0, 1410, 'Last departure'), step: int(d.step, 15, 240, 'Every'), turnaround: int(d.turnaround, 0, 120, 'Time at the jetty'), notice: int(d.notice, 0, 2880, 'Notice'), horizon: int(d.horizon, 1, 365, 'Days ahead'), maxPets: int(d.maxPets, 0, 20, 'Most pets'), maxLuggage: int(d.maxLuggage, 0, 100, 'Most luggage'), accepting: d.accepting === true, phone: str(d.phone, 30), email: str(d.email, 200), meet: { MUM: str(d.meet?.MUM, 200), MAN: str(d.meet?.MAN, 200) }, cancelText: str(d.cancelText, 2000) };
  if (s.close < s.open) throw new Refusal('The last departure must be after the first.'); if (s.phone && !phoneOk(s.phone)) throw new Refusal('Check the phone number.'); if (s.email && !emailOk(s.email)) throw new Refusal('Check the email address.');
  if ([...Object.values(s.fare), ...Object.values(s.weekendFare)].some(x => x > 0 && x < 100)) throw new Refusal('A fare must be at least ₹1.');
  if (s.accepting && !(s.fare.MUM && s.fare.MAN && s.phone && s.cancelText)) throw new Refusal('Before opening bookings, fill in both fares, the phone number and the cancellation terms.');
  return s;
}

export default handle(async (req, ctx) => {
  const url = new URL(req.url), what = url.pathname.split('/').pop(); if (!isCrew(req)) throw new Refusal('Please sign in.', 401, 'login');
  if (req.method === 'GET') {
    const s = await settings();
    if (what === 'settings') return json({ settings: s, live: canBook(s), ready: { razorpay: configured(), test: (process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_'), webhook: !!process.env.RAZORPAY_WEBHOOK_SECRET, mail: mailConfigured() } });
    if (what === 'upcoming') return json({ days: await q(`SELECT to_char(trip_date, 'YYYY-MM-DD') AS date, count(*)::int AS trips, sum(adults + children)::int AS guests FROM maybella_bookings WHERE status = 'confirmed' AND trip_date >= $1 GROUP BY trip_date ORDER BY trip_date LIMIT 60`, [indiaNow().date]), attention: (await q(`SELECT ${COLS} FROM maybella_bookings WHERE refund_state = 'due' OR (mail_state IN ('due', 'sending') AND mail_at < now() - interval '30 minutes') ORDER BY id DESC LIMIT 20`)).map(row) });
    if (what === 'day') {
      const date = url.searchParams.get('date'); if (!isDate(date)) throw new Refusal('Choose a date.');
      const list = await q(`SELECT ${COLS} FROM maybella_bookings WHERE trip_date = $1 AND status IN ('confirmed', 'cancelled', 'late') ORDER BY status <> 'confirmed', depart, id`, [date]);
      return json({ bookings: list.map(row), blocks: (await dayState(date)).blocks });
    }
    throw new Refusal('Not found.', 404);
  }
  const d = await body(req);
  if (what === 'logout') return json({ ok: true }, 200, { 'set-cookie': cookie('', 0, url.protocol === 'https:') });
  if (what === 'settings') { const s = readSettings(d); await q('UPDATE maybella_settings SET data = $1, updated_at = now() WHERE id = 1', [JSON.stringify(s)]); return json({ settings: withDefaults(s), live: canBook(withDefaults(s)) }); }
  if (what === 'block') {
    if (!isDate(d.date)) throw new Refusal('Choose a date.'); const a = int(d.start, 0, 1439, 'From'), z = int(d.end, 1, 1440, 'To'); if (z <= a) throw new Refusal('The end time must be after the start time.');
    await tx(async c => { await lockDay(c, d.date); await q('INSERT INTO maybella_blocks (trip_date, from_min, to_min, note) VALUES ($1, $2, $3, $4)', [d.date, a, z, str(d.note, 200)], c); }); return json({ ok: true }, 201);
  }
  if (what === 'unblock') { await q('DELETE FROM maybella_blocks WHERE id = $1', [int(+d.id, 1, 1e12, 'id')]); return json({ ok: true }); }
  if (what === 'add') { // a booking taken by phone or paid at the jetty
    const s = await settings(), t = readTrip(d, s, { crew: true });
    const b = await tx(async c => { await lockDay(c, t.date); const { trips, blocks } = await dayState(t.date, c), why = conflict(trips, t.from, t.time, s, blocks); if (why) throw new Refusal(`That time is not free: ${why.toLowerCase()}.`, 409); return insert(c, t, { status: 'confirmed', source: 'crew', amount: 0, note: str(d.note, 300), mail: 'confirmed', mail_state: 'due' }); });
    await later(ctx, sendDue(siteUrl(req), b.id)); return json(row(b), 201);
  }
  if (what === 'cancel') { const b = await cancel(int(+d.id, 1, 1e12, 'id'), d.refund); await later(ctx, sendDue(siteUrl(req), b.id)); return json(row(b)); }
  if (what === 'board') {
    const [b] = await q(`UPDATE maybella_bookings SET boarded_at = CASE WHEN $2 THEN coalesce(boarded_at, now()) END WHERE id = $1 AND status = 'confirmed' RETURNING ${COLS}`, [int(+d.id, 1, 1e12, 'id'), d.boarded !== false]);
    if (!b) throw new Refusal('This booking is not active.', 409); return json(row(b));
  }
  throw new Refusal('Not found.', 404);
});
export const config = { path: '/api/maybella/crew/*' };
