// Read-only: open times for a date, and a guest's boarding pass.
import { handle, json, q, settings, dayState, COLS, Refusal, siteUrl } from '../lib/core.mjs';
import { canBook, passed } from '../lib/bookings.mjs';
import { qrPng } from '../lib/mail.mjs';
import { isCrew } from '../lib/crew.mjs';
import { isDate, indiaNow, addDays } from '../../maybella/app/booking.js';

export default handle(async req => {
  const url = new URL(req.url), what = url.pathname.split('/').pop(), s = await settings();
  if (what === 'times') {
    const date = url.searchParams.get('date'), now = indiaNow(); if (!isDate(date) || date < now.date || date > addDays(now.date, s.horizon)) throw new Refusal('That date is not open for booking.');
    const { trips, blocks } = await dayState(date), { email, ...pub } = s;
    return json({ date, now, open: canBook(s), rules: { ...pub, email }, trips: trips.map(({ from, time }) => ({ from, time })), blocks: blocks.map(({ start, end }) => ({ start, end })) });
  }
  const t = url.searchParams.get('t') || ''; if (!/^[\w-]{32}$/.test(t)) throw new Refusal('This boarding pass link is not valid.', 404);
  const [b] = await q(`SELECT ${COLS} FROM maybella_bookings WHERE token = $1`, [t]); if (!b) throw new Refusal('This boarding pass link is not valid.', 404);
  if (what === 'qr.png') { if (b.status !== 'confirmed') throw new Refusal('This booking has no active pass.', 404); return new Response(await qrPng(b, siteUrl(req)), { headers: { 'content-type': 'image/png', 'cache-control': 'private, no-store' } }); }
  const crew = isCrew(req);
  return json({ ref: b.ref, status: b.status, from: b.origin, date: b.date, time: b.depart, adults: b.adults, children: b.children, pets: b.pets, luggage: b.luggage, amount: b.amount, source: b.source, refund: b.refund_amount, boarded: b.boarded_at, passed: passed(b), meet: s.meet[b.origin], phone: s.phone, email: s.email, cancelText: s.cancelText, crew: crew ? { id: b.id, mobile: b.mobile, email: b.email, note: b.note } : null });
});
export const config = { path: ['/api/maybella/times', '/api/maybella/pass', '/api/maybella/qr.png'], method: 'GET', rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
